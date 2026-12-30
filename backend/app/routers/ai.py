from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.database import get_db
from ..core.deps import get_current_user, rate_limit
from ..core.security import sanitize_text
from ..models import (
    AIGenerationRecord,
    PlatformSetting,
    Question,
    Quiz,
    UploadedDocument,
    User,
)
from ..schemas import AIGenerateRequest, AITutorRequest, RegenerateQuestionRequest
from ..services.adaptive import build_adaptive_profile
from ..services.ai_service import (
    AIGenerationError,
    ask_ai_tutor,
    generate_quiz_questions,
)
from ..services.document_processor import extract_text_from_bytes

router = APIRouter(prefix="/api/ai", tags=["AI Generation & AI Tutor"])


@router.get("/demo-preview")
async def landing_demo_preview(topic: str = "Neural Networks"):
    """Public landing page interactive AI demonstration (no auth required)."""
    questions, provider, warnings = await generate_quiz_questions(
        topic=sanitize_text(topic, 80) or "Neural Networks",
        difficulty="intermediate",
        question_count=3,
        question_types=["mcq", "true_false", "fill_blank"],
    )
    return {"topic": topic, "provider": provider, "questions": questions, "warnings": warnings}


@router.post("/upload-document", dependencies=[Depends(rate_limit("ai_upload", 20, 60))])
async def upload_document(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"Document exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    try:
        extracted_text, file_type = extract_text_from_bytes(file.filename or "doc.txt", content)
    except ValueError as exc:
        doc = UploadedDocument(
            user_id=user.id,
            file_name=sanitize_text(file.filename, 255) or "upload",
            file_type=Path(file.filename or "").suffix.lstrip(".") or "unknown",
            file_size_bytes=len(content),
            storage_reference="",
            processing_status="failed",
            error_message=str(exc),
        )
        db.add(doc)
        db.commit()
        raise HTTPException(status_code=400, detail=str(exc))

    safe_name = f"{user.id}_{uuid.uuid4().hex}_{Path(file.filename or 'doc').name}"
    dest = settings.DOCS_DIR / safe_name
    dest.write_bytes(content)

    doc = UploadedDocument(
        user_id=user.id,
        file_name=sanitize_text(file.filename, 255),
        file_type=file_type,
        file_size_bytes=len(content),
        storage_reference=str(dest),
        extracted_text=extracted_text[:40000],
        processing_status="completed",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return {
        "document_id": doc.id,
        "file_name": doc.file_name,
        "file_type": doc.file_type,
        "char_count": len(extracted_text),
        "preview": extracted_text[:420],
        "processing_status": doc.processing_status,
    }


@router.post("/generate-quiz", dependencies=[Depends(rate_limit("ai_gen", 20, 60))])
async def generate_quiz(
    payload: AIGenerateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Check configurable daily generation limit
    limit_row = db.query(PlatformSetting).filter(PlatformSetting.key == "ai_daily_generation_limit").first()
    daily_limit = int(limit_row.value_json) if limit_row and isinstance(limit_row.value_json, (int, float)) else 50
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_count = (
        db.query(AIGenerationRecord)
        .filter(AIGenerationRecord.user_id == user.id, AIGenerationRecord.created_at >= today_start)
        .count()
    )
    if today_count >= daily_limit:
        raise HTTPException(
            status_code=429,
            detail=f"Daily AI generation limit ({daily_limit}) reached. Try again tomorrow.",
        )

    source_text = None
    source_type = "topic"
    if payload.document_id:
        doc = db.query(UploadedDocument).filter(UploadedDocument.id == payload.document_id).first()
        if not doc or (doc.user_id != user.id and user.role != "admin"):
            raise HTTPException(status_code=404, detail="Uploaded document not found.")
        if doc.processing_status != "completed" or not doc.extracted_text:
            raise HTTPException(status_code=400, detail="Document has no extracted text available.")
        source_text = doc.extracted_text
        source_type = "document"

    provider_override = user.preferences.ai_provider_override if user.preferences else None
    record = AIGenerationRecord(
        user_id=user.id,
        document_id=payload.document_id,
        source_type=source_type,
        topic=sanitize_text(payload.topic, 200),
        difficulty=payload.difficulty,
        question_count=payload.question_count,
        generation_status="processing",
    )
    db.add(record)
    db.flush()

    try:
        questions, provider_used, warnings = await generate_quiz_questions(
            topic=payload.topic,
            difficulty=payload.difficulty,
            question_count=payload.question_count,
            question_types=payload.question_types,
            language=payload.language,
            source_text=source_text,
            include_explanations=payload.include_explanations,
            provider_override=provider_override,
        )
        record.model_provider = provider_used
        record.generation_status = "completed"
        db.commit()
    except AIGenerationError as exc:
        record.generation_status = "failed"
        record.error_message = str(exc)
        db.commit()
        raise HTTPException(status_code=502, detail=str(exc))

    return {
        "generation_id": record.id,
        "topic": payload.topic,
        "difficulty": payload.difficulty,
        "source_type": source_type,
        "document_id": payload.document_id,
        "provider_used": provider_used,
        "validation_warnings": warnings,
        "questions": questions,
    }


@router.post("/regenerate-question")
async def regenerate_single_question(
    payload: RegenerateQuestionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    source_text = None
    if payload.document_id:
        doc = db.query(UploadedDocument).filter(UploadedDocument.id == payload.document_id).first()
        if doc and (doc.user_id == user.id or user.role == "admin"):
            source_text = doc.extracted_text

    questions, provider, _ = await generate_quiz_questions(
        topic=payload.topic,
        difficulty=payload.difficulty,
        question_count=1,
        question_types=[payload.question_type],
        source_text=source_text,
    )
    return {"provider": provider, "question": questions[0]}


@router.get("/history")
def generation_history(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AIGenerationRecord)
        .filter(AIGenerationRecord.user_id == user.id)
        .order_by(AIGenerationRecord.created_at.desc())
        .limit(25)
        .all()
    )
    return [
        {
            "id": r.id,
            "source_type": r.source_type,
            "topic": r.topic,
            "difficulty": r.difficulty,
            "question_count": r.question_count,
            "model_provider": r.model_provider,
            "generation_status": r.generation_status,
            "error_message": r.error_message,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/tutor", dependencies=[Depends(rate_limit("ai_tutor", 40, 60))])
async def ai_tutor_chat(
    payload: AITutorRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    source_text = None
    if payload.quiz_id:
        quiz = db.query(Quiz).filter(Quiz.id == payload.quiz_id).first()
        if quiz and quiz.source_document_id:
            doc = db.query(UploadedDocument).filter(UploadedDocument.id == quiz.source_document_id).first()
            if doc:
                source_text = doc.extracted_text
    elif payload.question_id:
        q = db.query(Question).filter(Question.id == payload.question_id).first()
        if q and q.quiz and q.quiz.source_document_id:
            doc = db.query(UploadedDocument).filter(UploadedDocument.id == q.quiz.source_document_id).first()
            if doc:
                source_text = doc.extracted_text

    adaptive = build_adaptive_profile(db, user)
    weak_names = [w["topic"] for w in adaptive["weak_topics"]]

    return await ask_ai_tutor(
        question_text=sanitize_text(payload.question_text, 1000),
        explanation=sanitize_text(payload.explanation, 1000),
        user_message=sanitize_text(payload.user_message, 800),
        level=payload.level if payload.level in ("beginner", "intermediate", "advanced") else "intermediate",
        mode=payload.mode if payload.mode in ("explain", "example", "revision") else "explain",
        source_text=source_text,
        weak_topics=weak_names,
    )
