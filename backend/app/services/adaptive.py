from __future__ import annotations

from collections import defaultdict
from typing import Any, Dict, List

from sqlalchemy.orm import Session, joinedload

from ..models import Category, Question, Quiz, QuizAttempt, User, UserAnswer


def build_adaptive_profile(db: Session, user: User) -> Dict[str, Any]:
    """
    Analyze historical accuracy, response times, and difficulty performance
    to detect weak topics, adjust recommended difficulty, and generate learning paths.
    """
    attempts = (
        db.query(QuizAttempt)
        .options(joinedload(QuizAttempt.quiz).joinedload(Quiz.category))
        .filter(QuizAttempt.user_id == user.id, QuizAttempt.status == "completed")
        .order_by(QuizAttempt.completed_at.desc())
        .all()
    )

    answers = (
        db.query(UserAnswer)
        .join(QuizAttempt, UserAnswer.attempt_id == QuizAttempt.id)
        .options(joinedload(UserAnswer.question).joinedload(Question.quiz).joinedload(Quiz.category))
        .filter(QuizAttempt.user_id == user.id)
        .all()
    )

    topic_stats: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"correct": 0, "total": 0, "total_time": 0.0, "subject": "General"}
    )
    subject_stats: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"correct": 0, "total": 0, "attempts": 0}
    )

    for ans in answers:
        q = ans.question
        if not q:
            continue
        topic = q.topic_tag or (q.quiz.topic if q.quiz else "General")
        subj = q.quiz.category.name if (q.quiz and q.quiz.category) else "General"
        topic_stats[topic]["total"] += 1
        topic_stats[topic]["subject"] = subj
        topic_stats[topic]["total_time"] += float(ans.response_time_seconds or 15.0)
        if ans.is_correct:
            topic_stats[topic]["correct"] += 1

        subject_stats[subj]["total"] += 1
        if ans.is_correct:
            subject_stats[subj]["correct"] += 1

    topic_breakdown = []
    weak_topics = []
    strong_topics = []
    for topic, st in topic_stats.items():
        acc = round((st["correct"] / st["total"]) * 100, 1) if st["total"] else 0.0
        avg_t = round(st["total_time"] / st["total"], 1) if st["total"] else 0.0
        row = {
            "topic": topic,
            "subject": st["subject"],
            "accuracy": acc,
            "questions_answered": st["total"],
            "avg_response_seconds": avg_t,
        }
        topic_breakdown.append(row)
        if acc < 70.0:
            weak_topics.append(row)
        else:
            strong_topics.append(row)

    topic_breakdown.sort(key=lambda x: x["accuracy"])
    weak_topics.sort(key=lambda x: x["accuracy"])
    strong_topics.sort(key=lambda x: x["accuracy"], reverse=True)

    # Adaptive difficulty recommendation (FR-054)
    recent_accs = [a.accuracy for a in attempts[:5]]
    avg_recent = sum(recent_accs) / len(recent_accs) if recent_accs else 65.0
    if avg_recent >= 82.0:
        recommended_difficulty = "advanced"
    elif avg_recent >= 58.0:
        recommended_difficulty = "intermediate"
    else:
        recommended_difficulty = "beginner"

    # Recommended quizzes (FR-055)
    preferred_subjects = set(user.preferences.preferred_subjects if user.preferences else [])
    weak_topic_names = {w["topic"].lower() for w in weak_topics}
    candidate_quizzes = (
        db.query(Quiz)
        .options(joinedload(Quiz.category), joinedload(Quiz.questions))
        .filter(Quiz.is_published == True, Quiz.visibility == "public", Quiz.moderation_status == "approved")
        .all()
    )

    scored_recs = []
    for qz in candidate_quizzes:
        score = 0.0
        reasons = []
        if qz.difficulty == recommended_difficulty:
            score += 3.0
            reasons.append(f"Matches your {recommended_difficulty} adaptive level")
        if qz.category and qz.category.name in preferred_subjects:
            score += 2.5
            reasons.append(f"In preferred subject: {qz.category.name}")
        if qz.topic and qz.topic.lower() in weak_topic_names:
            score += 4.0
            reasons.append(f"Targets weak topic: {qz.topic}")
        if not any(a.quiz_id == qz.id for a in attempts):
            score += 1.5
            reasons.append("New unattempted quiz")
        scored_recs.append((score, qz, reasons))

    scored_recs.sort(key=lambda x: x[0], reverse=True)
    recommended_quizzes = [
        {
            "id": qz.id,
            "title": qz.title,
            "topic": qz.topic,
            "difficulty": qz.difficulty,
            "category_name": qz.category.name if qz.category else "General",
            "question_count": len(qz.questions),
            "time_limit_minutes": qz.time_limit_minutes,
            "reason": reasons[0] if reasons else "Recommended for your learning path",
        }
        for _, qz, reasons in scored_recs[:4]
    ]

    # Learning paths (FR-057)
    categories = db.query(Category).limit(4).all()
    learning_paths = []
    for cat in categories:
        st = subject_stats.get(cat.name, {"correct": 0, "total": 0})
        mastery = round((st["correct"] / st["total"]) * 100, 1) if st["total"] else 0.0
        next_step = "Beginner Foundations" if mastery < 45 else ("Intermediate Practice" if mastery < 80 else "Advanced Mastery")
        learning_paths.append({
            "subject": cat.name,
            "color": cat.color,
            "mastery_percent": mastery,
            "questions_practiced": st["total"],
            "current_stage": next_step,
        })

    # AI Performance Coach summary (FR-088)
    coach_tips = []
    if weak_topics:
        top_weak = weak_topics[0]
        coach_tips.append(
            f"Your accuracy in **{top_weak['topic']}** is {top_weak['accuracy']}%. Try a 5-question Revision Mode sprint to lock in key concepts."
        )
    if recent_accs and len(recent_accs) >= 2:
        delta = round(recent_accs[0] - recent_accs[-1], 1)
        if delta > 0:
            coach_tips.append(f"Great upward momentum: your accuracy improved by +{delta}% across recent quizzes!")
        elif delta < 0:
            coach_tips.append("Your recent scores dipped slightly — consider switching to untimed review or Beginner explanations in the AI Tutor.")
    if not coach_tips:
        coach_tips.append("Complete your first couple of quizzes to unlock personalized weak-topic diagnostics and adaptive difficulty tuning.")

    return {
        "recommended_difficulty": recommended_difficulty,
        "recent_average_accuracy": round(avg_recent, 1),
        "weak_topics": weak_topics[:6],
        "strong_topics": strong_topics[:6],
        "topic_breakdown": topic_breakdown,
        "recommended_quizzes": recommended_quizzes,
        "learning_paths": learning_paths,
        "coach_tips": coach_tips,
    }
