from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.deps import get_current_user
from ..models import Challenge, Quiz, QuizAttempt, User, UserChallengeProgress
from ..services.adaptive import build_adaptive_profile
from ..services.gamification import level_progress_info

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Adaptive Learning"])


@router.get("/dashboard")
def get_dashboard_overview(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempts = (
        db.query(QuizAttempt)
        .options(joinedload(QuizAttempt.quiz).joinedload(Quiz.category))
        .filter(QuizAttempt.user_id == user.id, QuizAttempt.status == "completed")
        .order_by(QuizAttempt.completed_at.desc())
        .all()
    )
    total_attempts = len(attempts)
    avg_accuracy = round(sum(a.accuracy for a in attempts) / total_attempts, 1) if total_attempts else 0.0
    highest_score = round(max((a.accuracy for a in attempts), default=0.0), 1)
    total_minutes = round(sum(a.time_taken_seconds for a in attempts) / 60.0, 1)

    # Weekly activity (last 7 days)
    now = datetime.now(timezone.utc)
    daily_buckets = {}
    for i in range(6, -1, -1):
        d = (now - timedelta(days=i)).strftime("%Y-%m-%d")
        daily_buckets[d] = {
            "date": d,
            "label": (now - timedelta(days=i)).strftime("%a"),
            "quizzes": 0,
            "xp": 0,
            "avg_accuracy": 0.0,
            "_accs": [],
        }
    for a in attempts:
        if a.completed_at:
            dkey = a.completed_at.strftime("%Y-%m-%d")
            if dkey in daily_buckets:
                daily_buckets[dkey]["quizzes"] += 1
                daily_buckets[dkey]["xp"] += int(a.xp_earned or 0)
                daily_buckets[dkey]["_accs"].append(a.accuracy)

    weekly_activity = []
    for item in daily_buckets.values():
        accs = item.pop("_accs")
        item["avg_accuracy"] = round(sum(accs) / len(accs), 1) if accs else 0.0
        weekly_activity.append(item)

    # Daily challenge spotlight
    daily_key = now.strftime("%Y-%m-%d")
    daily_challenge = db.query(Challenge).filter(Challenge.challenge_type == "daily").first()
    daily_progress = None
    if daily_challenge:
        prog = (
            db.query(UserChallengeProgress)
            .filter(
                UserChallengeProgress.user_id == user.id,
                UserChallengeProgress.challenge_id == daily_challenge.id,
                UserChallengeProgress.period_key == daily_key,
            )
            .first()
        )
        daily_progress = {
            "id": daily_challenge.id,
            "title": daily_challenge.title,
            "description": daily_challenge.description,
            "target_count": daily_challenge.target_count,
            "xp_reward": daily_challenge.xp_reward,
            "progress": prog.progress if prog else 0,
            "completed": prog.completed if prog else False,
        }

    adaptive = build_adaptive_profile(db, user)

    # Recent quizzes (user's own or attempted)
    my_quizzes = (
        db.query(Quiz)
        .options(joinedload(Quiz.category), joinedload(Quiz.questions))
        .filter(Quiz.creator_id == user.id)
        .order_by(Quiz.created_at.desc())
        .limit(6)
        .all()
    )

    return {
        "metrics": {
            "total_quizzes_attempted": total_attempts,
            "average_accuracy": avg_accuracy,
            "highest_score": highest_score,
            "total_learning_minutes": total_minutes,
            "total_xp": user.xp,
            "level": user.level,
            "level_progress": level_progress_info(user),
            "streak_days": user.streak_days,
        },
        "weekly_activity": weekly_activity,
        "recent_attempts": [
            {
                "attempt_id": a.id,
                "quiz_id": a.quiz_id,
                "quiz_title": a.quiz.title if a.quiz else "Quiz",
                "category_name": a.quiz.category.name if (a.quiz and a.quiz.category) else "General",
                "accuracy": a.accuracy,
                "score": a.score,
                "max_score": a.max_score,
                "xp_earned": a.xp_earned,
                "completed_at": a.completed_at.isoformat() if a.completed_at else None,
            }
            for a in attempts[:6]
        ],
        "my_quizzes": [
            {
                "id": qz.id,
                "title": qz.title,
                "topic": qz.topic,
                "difficulty": qz.difficulty,
                "is_ai_generated": qz.is_ai_generated,
                "question_count": len(qz.questions),
                "created_at": qz.created_at.isoformat() if qz.created_at else None,
            }
            for qz in my_quizzes
        ],
        "daily_challenge": daily_progress,
        "recommended_quizzes": adaptive["recommended_quizzes"],
        "recommended_difficulty": adaptive["recommended_difficulty"],
    }


@router.get("/performance")
def get_performance_analytics(
    days: int = Query(default=0, ge=0, le=365),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(QuizAttempt)
        .options(joinedload(QuizAttempt.quiz).joinedload(Quiz.category))
        .filter(QuizAttempt.user_id == user.id, QuizAttempt.status == "completed")
    )
    if days > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        q = q.filter(QuizAttempt.completed_at >= cutoff)
    attempts = q.order_by(QuizAttempt.completed_at.asc()).all()

    total_q_answered = sum(a.correct_count + a.incorrect_count + a.unanswered_count for a in attempts)
    total_correct = sum(a.correct_count for a in attempts)
    total_incorrect = sum(a.incorrect_count for a in attempts)
    avg_acc = round(sum(a.accuracy for a in attempts) / len(attempts), 1) if attempts else 0.0
    highest = round(max((a.accuracy for a in attempts), default=0.0), 1)
    study_minutes = round(sum(a.time_taken_seconds for a in attempts) / 60.0, 1)

    # Subject-wise analytics
    subj_map = defaultdict(lambda: {"accuracies": [], "attempts": 0, "correct": 0, "total": 0})
    progress_series = []
    for idx, a in enumerate(attempts):
        sname = a.quiz.category.name if (a.quiz and a.quiz.category) else "General"
        subj_map[sname]["accuracies"].append(a.accuracy)
        subj_map[sname]["attempts"] += 1
        subj_map[sname]["correct"] += a.correct_count
        subj_map[sname]["total"] += (a.correct_count + a.incorrect_count + a.unanswered_count)
        progress_series.append({
            "label": f"Quiz {idx + 1}",
            "quiz_title": a.quiz.title if a.quiz else f"Quiz {idx + 1}",
            "accuracy": a.accuracy,
            "score": a.score,
            "minutes": round(a.time_taken_seconds / 60.0, 1),
            "date": a.completed_at.strftime("%b %d") if a.completed_at else "",
        })

    subject_performance = [
        {
            "subject": sname,
            "accuracy": round(sum(v["accuracies"]) / len(v["accuracies"]), 1),
            "attempts": v["attempts"],
            "correct": v["correct"],
            "total_questions": v["total"],
        }
        for sname, v in subj_map.items()
    ]

    # Improvement delta (FR-089)
    improvement_delta = 0.0
    if len(attempts) >= 2:
        first_half = attempts[: len(attempts) // 2]
        second_half = attempts[len(attempts) // 2 :]
        avg1 = sum(a.accuracy for a in first_half) / len(first_half)
        avg2 = sum(a.accuracy for a in second_half) / len(second_half)
        improvement_delta = round(avg2 - avg1, 1)

    adaptive = build_adaptive_profile(db, user)

    return {
        "kpis": {
            "total_questions_answered": total_q_answered,
            "total_quizzes": len(attempts),
            "average_accuracy": avg_acc,
            "highest_score": highest,
            "study_minutes": study_minutes,
            "correct_percentage": round((total_correct / total_q_answered) * 100, 1) if total_q_answered else 0.0,
            "incorrect_percentage": round((total_incorrect / total_q_answered) * 100, 1) if total_q_answered else 0.0,
            "improvement_delta": improvement_delta,
            "xp": user.xp,
            "level": user.level,
            "level_progress": level_progress_info(user),
            "streak_days": user.streak_days,
        },
        "subject_performance": subject_performance,
        "progress_series": progress_series,
        "adaptive": adaptive,
    }


@router.get("/export")
def export_analytics_csv(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempts = (
        db.query(QuizAttempt)
        .options(joinedload(QuizAttempt.quiz).joinedload(Quiz.category))
        .filter(QuizAttempt.user_id == user.id)
        .order_by(QuizAttempt.completed_at.desc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Attempt ID", "Quiz Title", "Subject", "Score", "Max Score", "Accuracy (%)", "Time (s)", "XP Earned", "Completed At"])
    for a in attempts:
        writer.writerow([
            a.id,
            a.quiz.title if a.quiz else "",
            a.quiz.category.name if (a.quiz and a.quiz.category) else "General",
            a.score,
            a.max_score,
            a.accuracy,
            a.time_taken_seconds,
            a.xp_earned,
            a.completed_at.isoformat() if a.completed_at else "",
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=quizflow_analytics_report.csv"},
    )
