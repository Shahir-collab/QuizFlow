from __future__ import annotations

import random
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.deps import get_current_user, get_current_user_optional
from ..core.security import sanitize_text
from ..models import (
    Bookmark,
    Question,
    Quiz,
    QuizAttempt,
    User,
    UserAnswer,
)
from ..schemas import BookmarkRequest, QuizSubmitRequest
from ..services.gamification import (
    award_xp,
    evaluate_achievements,
    update_challenges_progress,
    update_user_streak,
)
from ..services.scoring import evaluate_question_answer
from .quizzes import serialize_question, serialize_quiz_summary

router = APIRouter(prefix="/api/attempts", tags=["Quiz Execution, Scoring & Revision"])


@router.get("/play/{quiz_id}")
def prepare_quiz_session(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_current_user_optional),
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
    if quiz.visibility == "private" and (
        not current_user or (current_user.id != quiz.creator_id and current_user.role != "admin")
    ):
        raise HTTPException(status_code=403, detail="This quiz is private.")

    questions = list(quiz.questions)
    if quiz.randomize_questions:
        random.shuffle(questions)

    serialized_qs = []
    for q in questions:
        sq = serialize_question(q, include_answers=False)
        if quiz.randomize_options and q.question_type in ("mcq", "multiple_select", "image_based", "code_based"):
            random.shuffle(sq["options"])
        serialized_qs.append(sq)

    bookmarked_ids = []
    if current_user:
        bookmarked_ids = [
            b.question_id
            for b in db.query(Bookmark).filter(Bookmark.user_id == current_user.id).all()
        ]

    data = serialize_quiz_summary(quiz)
    data["questions"] = serialized_qs
    data["bookmarked_question_ids"] = bookmarked_ids
    return data


@router.post("/submit/{quiz_id}")
def submit_quiz_attempt(
    quiz_id: int,
    payload: QuizSubmitRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = (
        db.query(Quiz)
        .options(joinedload(Quiz.questions).joinedload(Question.options))
        .filter(Quiz.id == quiz_id)
        .first()
    )
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")

    q_map = {q.id: q for q in quiz.questions}
    ans_map = {a.question_id: a for a in payload.answers}

    total_score = 0.0
    max_score = sum(float(q.points or 1.0) for q in quiz.questions)
    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0

    attempt = QuizAttempt(
        user_id=user.id,
        quiz_id=quiz.id,
        max_score=max_score,
        time_taken_seconds=max(0, int(payload.time_taken_seconds)),
        status="completed",
        completed_at=datetime.now(timezone.utc),
    )
    db.add(attempt)
    db.flush()

    review_items = []
    for q in quiz.questions:
        submitted = ans_map.get(q.id)
        sub_val = submitted.answer if submitted else None
        resp_time = float(submitted.response_time_seconds if submitted else 0.0)

        is_corr, is_unans, pts, correct_summary = evaluate_question_answer(
            q,
            sub_val,
            negative_marking=quiz.negative_marking,
            negative_mark_value=quiz.negative_mark_value,
        )
        total_score += pts
        if is_unans:
            unanswered_count += 1
        elif is_corr:
            correct_count += 1
        else:
            incorrect_count += 1

        db.add(
            UserAnswer(
                attempt_id=attempt.id,
                question_id=q.id,
                selected_answer_json=sub_val,
                is_correct=is_corr,
                is_unanswered=is_unans,
                points_awarded=pts,
                response_time_seconds=resp_time,
            )
        )
        review_items.append({
            "question_id": q.id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "topic_tag": q.topic_tag,
            "selected_answer": sub_val,
            "is_correct": is_corr,
            "is_unanswered": is_unans,
            "points_awarded": pts,
            "max_points": float(q.points or 1.0),
            "correct_answer": correct_summary if quiz.allow_review else None,
            "explanation": q.explanation if quiz.allow_review else None,
            "options": [
                {
                    "id": o.id,
                    "option_text": o.option_text,
                    "is_correct": o.is_correct if quiz.allow_review else None,
                    "match_pair_text": o.match_pair_text if quiz.allow_review else None,
                }
                for o in q.options
            ],
        })

    total_score = round(max(0.0, total_score), 2)
    total_q = len(quiz.questions)
    accuracy = round((correct_count / total_q) * 100, 1) if total_q else 0.0

    attempt.score = total_score
    attempt.accuracy = accuracy
    attempt.correct_count = correct_count
    attempt.incorrect_count = incorrect_count
    attempt.unanswered_count = unanswered_count

    quiz.play_count = int(quiz.play_count or 0) + 1

    # Gamification rewards
    update_user_streak(user)
    raw_xp = (correct_count * 15) + (30 if accuracy >= 50 else 10) + (25 if accuracy == 100 else 0)
    granted_xp = award_xp(
        db,
        user,
        raw_xp,
        activity_type="quiz_completion",
        reference_id=f"attempt:{attempt.id}",
        description=f"Completed '{quiz.title}' ({accuracy}% accuracy)",
    )
    attempt.xp_earned = granted_xp

    update_challenges_progress(
        db,
        user,
        quizzes_delta=1 if accuracy >= 60 else 0,
        questions_delta=total_q,
        correct_delta=correct_count,
    )
    unlocked_achievements = evaluate_achievements(db, user, latest_attempt=attempt)

    db.commit()
    db.refresh(user)

    return {
        "attempt_id": attempt.id,
        "quiz_id": quiz.id,
        "quiz_title": quiz.title,
        "source_document_id": quiz.source_document_id,
        "score": total_score,
        "max_score": max_score,
        "accuracy": accuracy,
        "passed": accuracy >= quiz.pass_percentage,
        "correct_count": correct_count,
        "incorrect_count": incorrect_count,
        "unanswered_count": unanswered_count,
        "time_taken_seconds": attempt.time_taken_seconds,
        "xp_earned": granted_xp,
        "new_total_xp": user.xp,
        "new_level": user.level,
        "streak_days": user.streak_days,
        "unlocked_achievements": unlocked_achievements,
        "allow_review": quiz.allow_review,
        "review": review_items,
    }


@router.get("/history")
def get_quiz_history(
    quiz_id: int | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(QuizAttempt)
        .options(joinedload(QuizAttempt.quiz).joinedload(Quiz.category))
        .filter(QuizAttempt.user_id == user.id)
    )
    if quiz_id:
        q = q.filter(QuizAttempt.quiz_id == quiz_id)
    attempts = q.order_by(QuizAttempt.completed_at.desc()).limit(50).all()
    return [
        {
            "attempt_id": a.id,
            "quiz_id": a.quiz_id,
            "quiz_title": a.quiz.title if a.quiz else "Deleted Quiz",
            "category_name": a.quiz.category.name if (a.quiz and a.quiz.category) else "General",
            "difficulty": a.quiz.difficulty if a.quiz else "intermediate",
            "score": a.score,
            "max_score": a.max_score,
            "accuracy": a.accuracy,
            "correct_count": a.correct_count,
            "incorrect_count": a.incorrect_count,
            "unanswered_count": a.unanswered_count,
            "time_taken_seconds": a.time_taken_seconds,
            "xp_earned": a.xp_earned,
            "completed_at": a.completed_at.isoformat() if a.completed_at else None,
        }
        for a in attempts
    ]


@router.get("/attempt/{attempt_id}")
def get_attempt_detail(
    attempt_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = (
        db.query(QuizAttempt)
        .options(
            joinedload(QuizAttempt.quiz),
            joinedload(QuizAttempt.answers).joinedload(UserAnswer.question).joinedload(Question.options),
        )
        .filter(QuizAttempt.id == attempt_id)
        .first()
    )
    if not attempt:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if attempt.user_id != user.id and user.role not in ("admin", "educator"):
        raise HTTPException(status_code=403, detail="Unauthorized.")

    return {
        "attempt_id": attempt.id,
        "quiz_id": attempt.quiz_id,
        "quiz_title": attempt.quiz.title if attempt.quiz else "",
        "source_document_id": attempt.quiz.source_document_id if attempt.quiz else None,
        "score": attempt.score,
        "max_score": attempt.max_score,
        "accuracy": attempt.accuracy,
        "correct_count": attempt.correct_count,
        "incorrect_count": attempt.incorrect_count,
        "unanswered_count": attempt.unanswered_count,
        "time_taken_seconds": attempt.time_taken_seconds,
        "xp_earned": attempt.xp_earned,
        "completed_at": attempt.completed_at.isoformat() if attempt.completed_at else None,
        "review": [
            {
                "question_id": ans.question_id,
                "question_text": ans.question.question_text if ans.question else "",
                "question_type": ans.question.question_type if ans.question else "mcq",
                "topic_tag": ans.question.topic_tag if ans.question else "",
                "selected_answer": ans.selected_answer_json,
                "is_correct": ans.is_correct,
                "is_unanswered": ans.is_unanswered,
                "points_awarded": ans.points_awarded,
                "max_points": float(ans.question.points or 1.0) if ans.question else 1.0,
                "explanation": ans.question.explanation if ans.question else "",
                "options": [
                    {
                        "id": o.id,
                        "option_text": o.option_text,
                        "is_correct": o.is_correct,
                        "match_pair_text": o.match_pair_text,
                    }
                    for o in (ans.question.options if ans.question else [])
                ],
            }
            for ans in attempt.answers
        ],
    }


@router.get("/bookmarks")
def list_bookmarks(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Bookmark)
        .options(joinedload(Bookmark.question).joinedload(Question.options), joinedload(Bookmark.question).joinedload(Question.quiz))
        .filter(Bookmark.user_id == user.id)
        .order_by(Bookmark.created_at.desc())
        .all()
    )
    return [
        {
            "id": b.id,
            "question_id": b.question_id,
            "note": b.note or "",
            "quiz_id": b.question.quiz_id if b.question else None,
            "quiz_title": b.question.quiz.title if (b.question and b.question.quiz) else "",
            "created_at": b.created_at.isoformat() if b.created_at else None,
            "question": serialize_question(b.question, include_answers=True) if b.question else None,
        }
        for b in rows
        if b.question is not None
    ]


@router.post("/bookmarks")
def toggle_bookmark(
    payload: BookmarkRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(Bookmark)
        .filter(Bookmark.user_id == user.id, Bookmark.question_id == payload.question_id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"bookmarked": False, "question_id": payload.question_id}
    if not db.query(Question).filter(Question.id == payload.question_id).first():
        raise HTTPException(status_code=404, detail="Question not found.")
    db.add(
        Bookmark(
            user_id=user.id,
            question_id=payload.question_id,
            note=sanitize_text(payload.note, 500),
        )
    )
    db.commit()
    return {"bookmarked": True, "question_id": payload.question_id}


@router.get("/revision-pool")
def get_revision_pool(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """FR-056, FR-092, FR-093: Collect bookmarked and previously missed questions for Revision Mode."""
    wrong_answers = (
        db.query(UserAnswer)
        .join(QuizAttempt, UserAnswer.attempt_id == QuizAttempt.id)
        .options(joinedload(UserAnswer.question).joinedload(Question.options), joinedload(UserAnswer.question).joinedload(Question.quiz))
        .filter(QuizAttempt.user_id == user.id, UserAnswer.is_correct == False)
        .order_by(UserAnswer.created_at.desc())
        .limit(40)
        .all()
    )
    bookmarks = (
        db.query(Bookmark)
        .options(joinedload(Bookmark.question).joinedload(Question.options), joinedload(Bookmark.question).joinedload(Question.quiz))
        .filter(Bookmark.user_id == user.id)
        .all()
    )

    seen = set()
    mistakes = []
    for wa in wrong_answers:
        if wa.question and wa.question.id not in seen:
            seen.add(wa.question.id)
            qdata = serialize_question(wa.question, include_answers=True)
            qdata["quiz_title"] = wa.question.quiz.title if wa.question.quiz else ""
            qdata["source"] = "mistake"
            mistakes.append(qdata)

    saved = []
    for bm in bookmarks:
        if bm.question:
            qdata = serialize_question(bm.question, include_answers=True)
            qdata["quiz_title"] = bm.question.quiz.title if bm.question.quiz else ""
            qdata["note"] = bm.note or ""
            qdata["source"] = "bookmark"
            saved.append(qdata)

    return {"mistakes": mistakes, "bookmarks": saved}
