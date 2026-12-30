from __future__ import annotations

import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from ..core.config import get_settings
from ..core.database import get_db
from ..core.deps import get_current_user, get_current_user_optional
from ..core.security import sanitize_text
from ..models import (
    AnswerOption,
    Category,
    ContentReport,
    Question,
    Quiz,
    QuizRating,
    User,
)
from ..schemas import ContentReportRequest, QuizCreateRequest, QuizRatingRequest

router = APIRouter(prefix="/api/quizzes", tags=["Quizzes & Discovery"])


def serialize_quiz_summary(quiz: Quiz) -> dict:
    return {
        "id": quiz.id,
        "title": quiz.title,
        "description": quiz.description or "",
        "topic": quiz.topic,
        "difficulty": quiz.difficulty,
        "visibility": quiz.visibility,
        "moderation_status": quiz.moderation_status,
        "is_published": quiz.is_published,
        "is_ai_generated": quiz.is_ai_generated,
        "source_document_id": quiz.source_document_id,
        "time_limit_minutes": quiz.time_limit_minutes,
        "per_question_seconds": quiz.per_question_seconds,
        "randomize_questions": quiz.randomize_questions,
        "randomize_options": quiz.randomize_options,
        "negative_marking": quiz.negative_marking,
        "negative_mark_value": quiz.negative_mark_value,
        "allow_review": quiz.allow_review,
        "pass_percentage": quiz.pass_percentage,
        "play_count": quiz.play_count,
        "avg_rating": round(float(quiz.avg_rating or 0.0), 2),
        "rating_count": quiz.rating_count,
        "question_count": len(quiz.questions),
        "category": {
            "id": quiz.category.id,
            "name": quiz.category.name,
            "slug": quiz.category.slug,
            "color": quiz.category.color,
            "icon": quiz.category.icon,
        }
        if quiz.category
        else None,
        "creator": {
            "id": quiz.creator.id,
            "name": quiz.creator.name,
            "username": quiz.creator.username,
            "avatar_emoji": quiz.creator.avatar_emoji,
            "role": quiz.creator.role,
        }
        if quiz.creator
        else None,
        "created_at": quiz.created_at.isoformat() if quiz.created_at else None,
    }


def serialize_question(q: Question, include_answers: bool = False) -> dict:
    data = {
        "id": q.id,
        "question_text": q.question_text,
        "question_type": q.question_type,
        "difficulty": q.difficulty,
        "points": q.points,
        "question_order": q.question_order,
        "media_url": q.media_url,
        "code_snippet": q.code_snippet,
        "code_language": q.code_language,
        "topic_tag": q.topic_tag,
        "options": [
            {
                "id": o.id,
                "option_text": o.option_text,
                "option_order": o.option_order,
                **(
                    {"is_correct": o.is_correct, "match_pair_text": o.match_pair_text}
                    if include_answers
                    else {}
                ),
            }
            for o in q.options
        ],
    }
    if q.question_type == "matching" and not include_answers:
        # Send shuffled right-side targets separately so player cannot cheat from order
        targets = sorted([o.match_pair_text for o in q.options if o.match_pair_text])
        data["matching_targets"] = targets
    if include_answers:
        data["explanation"] = q.explanation or ""
        data["metadata_json"] = q.metadata_json or {}
    return data


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(Category).order_by(Category.name.asc()).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "slug": c.slug,
            "description": c.description or "",
            "icon": c.icon,
            "color": c.color,
        }
        for c in cats
    ]


@router.get("")
def list_quizzes(
    q: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    difficulty: Optional[str] = Query(default=None),
    min_questions: Optional[int] = Query(default=None),
    max_duration: Optional[int] = Query(default=None),
    sort: str = Query(default="popular"),  # popular, rating, newest
    mine: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    query = db.query(Quiz).options(
        joinedload(Quiz.category),
        joinedload(Quiz.creator),
        joinedload(Quiz.questions),
    )

    if mine:
        if not current_user:
            raise HTTPException(status_code=401, detail="Login required to view your quizzes.")
        query = query.filter(Quiz.creator_id == current_user.id)
    else:
        query = query.filter(
            Quiz.is_published == True,
            Quiz.visibility == "public",
            Quiz.moderation_status == "approved",
        )

    if q:
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Quiz.title.ilike(term),
                Quiz.description.ilike(term),
                Quiz.topic.ilike(term),
            )
        )
    if category_id:
        query = query.filter(Quiz.category_id == category_id)
    if difficulty and difficulty in ("beginner", "intermediate", "advanced"):
        query = query.filter(Quiz.difficulty == difficulty)
    if max_duration:
        query = query.filter(Quiz.time_limit_minutes <= max_duration)

    if sort == "rating":
        query = query.order_by(Quiz.avg_rating.desc(), Quiz.play_count.desc())
    elif sort == "newest":
        query = query.order_by(Quiz.created_at.desc())
    else:
        query = query.order_by(Quiz.play_count.desc(), Quiz.created_at.desc())

    quizzes = query.all()
    if min_questions:
        quizzes = [qz for qz in quizzes if len(qz.questions) >= min_questions]

    return [serialize_quiz_summary(qz) for qz in quizzes]


@router.get("/creator/{username}")
def get_creator_profile(username: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise HTTPException(status_code=404, detail="Creator not found.")
    quizzes = (
        db.query(Quiz)
        .options(joinedload(Quiz.category), joinedload(Quiz.creator), joinedload(Quiz.questions))
        .filter(
            Quiz.creator_id == user.id,
            Quiz.visibility == "public",
            Quiz.is_published == True,
            Quiz.moderation_status == "approved",
        )
        .order_by(Quiz.created_at.desc())
        .all()
    )
    total_plays = sum(qz.play_count for qz in quizzes)
    return {
        "creator": {
            "id": user.id,
            "name": user.name,
            "username": user.username,
            "avatar_emoji": user.avatar_emoji,
            "bio": user.bio or "",
            "role": user.role,
            "level": user.level,
            "total_plays": total_plays,
            "published_count": len(quizzes),
        },
        "quizzes": [serialize_quiz_summary(qz) for qz in quizzes],
    }


@router.get("/{quiz_id}")
def get_quiz_detail(
    quiz_id: int,
    include_answers: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    quiz = (
        db.query(Quiz)
        .options(
            joinedload(Quiz.category),
            joinedload(Quiz.creator),
            joinedload(Quiz.questions).joinedload(Question.options),
        )
        .filter(Quiz.id == quiz_id)
        .first()
    )
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")

    is_owner_or_admin = current_user and (
        current_user.id == quiz.creator_id or current_user.role == "admin"
    )
    if quiz.visibility == "private" and not is_owner_or_admin:
        raise HTTPException(status_code=403, detail="This quiz is private.")

    # Only reveal answer keys in detail endpoint to creator/admin or when reviewing explicitly allowed
    reveal = bool(include_answers and is_owner_or_admin)
    ratings = (
        db.query(QuizRating)
        .filter(QuizRating.quiz_id == quiz.id)
        .order_by(QuizRating.created_at.desc())
        .limit(10)
        .all()
    )
    data = serialize_quiz_summary(quiz)
    data["questions"] = [serialize_question(q, include_answers=reveal) for q in quiz.questions]
    data["reviews"] = [
        {
            "id": r.id,
            "rating": r.rating,
            "review_text": r.review_text or "",
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in ratings
    ]
    return data


def _save_questions_to_quiz(db: Session, quiz: Quiz, questions_input) -> None:
    for idx, qi in enumerate(questions_input):
        qobj = Question(
            quiz_id=quiz.id,
            question_text=sanitize_text(qi.question_text, 2000),
            question_type=qi.question_type,
            difficulty=qi.difficulty,
            explanation=sanitize_text(qi.explanation, 2000),
            points=float(qi.points or 1.0),
            question_order=idx,
            media_url=sanitize_text(qi.media_url, 500) or None,
            code_snippet=qi.code_snippet,
            code_language=sanitize_text(qi.code_language, 40) or None,
            topic_tag=sanitize_text(qi.topic_tag, 120) or quiz.topic,
            metadata_json=qi.metadata_json or {},
        )
        db.add(qobj)
        db.flush()
        for oidx, oi in enumerate(qi.options):
            db.add(
                AnswerOption(
                    question_id=qobj.id,
                    option_text=sanitize_text(oi.option_text, 600),
                    is_correct=bool(oi.is_correct),
                    option_order=oidx,
                    match_pair_text=sanitize_text(oi.match_pair_text, 600) or None,
                )
            )


@router.post("")
def create_quiz(
    payload: QuizCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.questions:
        raise HTTPException(status_code=400, detail="A quiz must contain at least one question.")

    quiz = Quiz(
        creator_id=user.id,
        category_id=payload.category_id,
        title=sanitize_text(payload.title, 200),
        description=sanitize_text(payload.description, 1500),
        topic=sanitize_text(payload.topic, 120) or "General",
        difficulty=payload.difficulty if payload.difficulty in ("beginner", "intermediate", "advanced") else "intermediate",
        visibility=payload.visibility if payload.visibility in ("public", "private", "unlisted") else "public",
        is_published=payload.is_published,
        is_ai_generated=payload.is_ai_generated,
        source_document_id=payload.source_document_id,
        time_limit_minutes=max(1, min(180, payload.time_limit_minutes)),
        per_question_seconds=payload.per_question_seconds,
        randomize_questions=payload.randomize_questions,
        randomize_options=payload.randomize_options,
        negative_marking=payload.negative_marking,
        negative_mark_value=max(0.0, float(payload.negative_mark_value)),
        allow_review=payload.allow_review,
        pass_percentage=payload.pass_percentage,
    )
    db.add(quiz)
    db.flush()
    _save_questions_to_quiz(db, quiz, payload.questions)
    db.commit()

    created = (
        db.query(Quiz)
        .options(joinedload(Quiz.category), joinedload(Quiz.creator), joinedload(Quiz.questions))
        .filter(Quiz.id == quiz.id)
        .first()
    )
    return serialize_quiz_summary(created)


@router.put("/{quiz_id}")
def update_quiz(
    quiz_id: int,
    payload: QuizCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if quiz.creator_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="You can only edit your own quizzes.")

    quiz.title = sanitize_text(payload.title, 200)
    quiz.description = sanitize_text(payload.description, 1500)
    quiz.category_id = payload.category_id
    quiz.topic = sanitize_text(payload.topic, 120) or quiz.topic
    quiz.difficulty = payload.difficulty
    quiz.visibility = payload.visibility
    quiz.is_published = payload.is_published
    quiz.time_limit_minutes = max(1, min(180, payload.time_limit_minutes))
    quiz.per_question_seconds = payload.per_question_seconds
    quiz.randomize_questions = payload.randomize_questions
    quiz.randomize_options = payload.randomize_options
    quiz.negative_marking = payload.negative_marking
    quiz.negative_mark_value = float(payload.negative_mark_value)
    quiz.allow_review = payload.allow_review
    quiz.pass_percentage = payload.pass_percentage

    # Replace questions cleanly
    for old_q in list(quiz.questions):
        db.delete(old_q)
    db.flush()
    _save_questions_to_quiz(db, quiz, payload.questions)
    db.commit()
    db.refresh(quiz)
    return serialize_quiz_summary(quiz)


@router.post("/{quiz_id}/duplicate")
def duplicate_quiz(
    quiz_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    src = (
        db.query(Quiz)
        .options(joinedload(Quiz.questions).joinedload(Question.options))
        .filter(Quiz.id == quiz_id)
        .first()
    )
    if not src:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if src.visibility == "private" and src.creator_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Cannot duplicate a private quiz.")

    copy_quiz = Quiz(
        creator_id=user.id,
        category_id=src.category_id,
        title=f"{src.title} (Copy)",
        description=src.description,
        topic=src.topic,
        difficulty=src.difficulty,
        visibility="private",
        is_published=False,
        is_ai_generated=src.is_ai_generated,
        time_limit_minutes=src.time_limit_minutes,
        per_question_seconds=src.per_question_seconds,
        randomize_questions=src.randomize_questions,
        randomize_options=src.randomize_options,
        negative_marking=src.negative_marking,
        negative_mark_value=src.negative_mark_value,
        allow_review=src.allow_review,
        pass_percentage=src.pass_percentage,
    )
    db.add(copy_quiz)
    db.flush()
    for q in src.questions:
        nq = Question(
            quiz_id=copy_quiz.id,
            question_text=q.question_text,
            question_type=q.question_type,
            difficulty=q.difficulty,
            explanation=q.explanation,
            points=q.points,
            question_order=q.question_order,
            media_url=q.media_url,
            code_snippet=q.code_snippet,
            code_language=q.code_language,
            topic_tag=q.topic_tag,
            metadata_json=q.metadata_json,
        )
        db.add(nq)
        db.flush()
        for o in q.options:
            db.add(
                AnswerOption(
                    question_id=nq.id,
                    option_text=o.option_text,
                    is_correct=o.is_correct,
                    option_order=o.option_order,
                    match_pair_text=o.match_pair_text,
                )
            )
    db.commit()
    db.refresh(copy_quiz)
    return serialize_quiz_summary(copy_quiz)


@router.patch("/{quiz_id}/publish")
def toggle_publish_quiz(
    quiz_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if quiz.creator_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Unauthorized.")
    quiz.is_published = not quiz.is_published
    db.commit()
    return {"id": quiz.id, "is_published": quiz.is_published}


@router.delete("/{quiz_id}")
def delete_quiz(
    quiz_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if quiz.creator_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="You can only delete your own quizzes.")
    db.delete(quiz)
    db.commit()
    return {"message": "Quiz deleted."}


@router.post("/{quiz_id}/rate")
def rate_quiz(
    quiz_id: int,
    payload: QuizRatingRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    existing = (
        db.query(QuizRating)
        .filter(QuizRating.quiz_id == quiz_id, QuizRating.user_id == user.id)
        .first()
    )
    if existing:
        existing.rating = payload.rating
        existing.review_text = sanitize_text(payload.review_text, 600)
    else:
        db.add(
            QuizRating(
                quiz_id=quiz_id,
                user_id=user.id,
                rating=payload.rating,
                review_text=sanitize_text(payload.review_text, 600),
            )
        )
    db.flush()
    all_r = db.query(QuizRating).filter(QuizRating.quiz_id == quiz_id).all()
    quiz.rating_count = len(all_r)
    quiz.avg_rating = round(sum(r.rating for r in all_r) / len(all_r), 2) if all_r else 0.0
    db.commit()
    return {"avg_rating": quiz.avg_rating, "rating_count": quiz.rating_count}


@router.post("/{quiz_id}/report")
def report_quiz(
    quiz_id: int,
    payload: ContentReportRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    report = ContentReport(
        reporter_id=user.id,
        quiz_id=quiz_id,
        reason=sanitize_text(payload.reason, 120),
        details=sanitize_text(payload.details, 1000),
    )
    db.add(report)
    db.commit()
    return {"message": "Report submitted for administrative review.", "report_id": report.id}


@router.post("/media/upload")
async def upload_question_media(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    settings = get_settings()
    ext = Path(file.filename or "").suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}:
        raise HTTPException(status_code=400, detail="Only image files (PNG, JPG, GIF, WEBP, SVG) are allowed.")
    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds maximum upload limit.")
    filename = f"{user.id}_{uuid.uuid4().hex}{ext}"
    dest = settings.MEDIA_DIR / filename
    dest.write_bytes(content)
    return {"media_url": f"/uploads/media/{filename}"}
