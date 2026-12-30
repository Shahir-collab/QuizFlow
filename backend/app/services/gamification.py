from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..core.seed import compute_level, xp_for_level
from ..models import (
    Achievement,
    Challenge,
    Notification,
    PlatformSetting,
    QuizAttempt,
    User,
    UserAchievement,
    UserChallengeProgress,
    XPTransaction,
)


def _get_setting(db: Session, key: str, default: int) -> int:
    row = db.query(PlatformSetting).filter(PlatformSetting.key == key).first()
    if row and isinstance(row.value_json, (int, float)):
        return int(row.value_json)
    return default


def award_xp(
    db: Session,
    user: User,
    amount: int,
    activity_type: str,
    description: str,
    reference_id: Optional[str] = None,
) -> int:
    """Award XP with FR-066 anti-abuse duplicate reference protection and daily XP cap."""
    if amount <= 0:
        return 0

    if reference_id:
        existing = (
            db.query(XPTransaction)
            .filter(
                XPTransaction.user_id == user.id,
                XPTransaction.activity_type == activity_type,
                XPTransaction.reference_id == reference_id,
            )
            .first()
        )
        if existing:
            return 0

    daily_cap = _get_setting(db, "daily_xp_cap", 2000)
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    earned_today = (
        db.query(func.coalesce(func.sum(XPTransaction.xp_amount), 0))
        .filter(
            XPTransaction.user_id == user.id,
            XPTransaction.created_at >= today_start,
        )
        .scalar()
    ) or 0

    remaining_cap = max(0, daily_cap - int(earned_today))
    granted = min(amount, remaining_cap)
    if granted <= 0:
        return 0

    prev_level = user.level
    user.xp = int(user.xp or 0) + granted
    user.level = compute_level(user.xp)

    db.add(
        XPTransaction(
            user_id=user.id,
            xp_amount=granted,
            activity_type=activity_type,
            reference_id=reference_id,
            description=description,
        )
    )

    if user.level > prev_level:
        db.add(
            Notification(
                user_id=user.id,
                notification_type="xp",
                title=f"Level Up! Reached Level {user.level}",
                message=f"You earned {granted} XP and advanced to Level {user.level}!",
                link="/badges",
            )
        )
    return granted


def update_user_streak(user: User) -> int:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
    if user.last_active_date == today:
        return user.streak_days
    if user.last_active_date == yesterday:
        user.streak_days = int(user.streak_days or 0) + 1
    else:
        user.streak_days = 1
    user.last_active_date = today
    return user.streak_days


def evaluate_achievements(db: Session, user: User, latest_attempt: Optional[QuizAttempt] = None) -> List[Dict]:
    """Check and unlock eligible achievements without duplicate grants (Business Rule #5 & #7)."""
    unlocked_now: List[Dict] = []
    attempts_count = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user.id, QuizAttempt.status == "completed")
        .count()
    )
    all_achievements = db.query(Achievement).all()
    existing_map = {
        ua.achievement_id: ua
        for ua in db.query(UserAchievement).filter(UserAchievement.user_id == user.id).all()
    }

    for ach in all_achievements:
        qualifies = False
        progress = 0
        if ach.code == "first_quiz":
            progress = min(1, attempts_count)
            qualifies = attempts_count >= 1
        elif ach.code == "perfect_score":
            best = (
                db.query(func.max(QuizAttempt.accuracy))
                .filter(QuizAttempt.user_id == user.id)
                .scalar()
            ) or 0
            progress = int(best)
            qualifies = best >= 100.0 or (latest_attempt is not None and latest_attempt.accuracy >= 100.0)
        elif ach.code == "ten_quizzes":
            progress = min(10, attempts_count)
            qualifies = attempts_count >= 10
        elif ach.code == "seven_day_streak":
            progress = min(7, int(user.streak_days or 0))
            qualifies = int(user.streak_days or 0) >= 7
        elif ach.code == "subject_master":
            high_scores = (
                db.query(QuizAttempt)
                .filter(QuizAttempt.user_id == user.id, QuizAttempt.accuracy >= 85.0)
                .count()
            )
            progress = min(3, high_scores)
            qualifies = high_scores >= 3

        if qualifies and ach.id not in existing_map:
            ua = UserAchievement(
                user_id=user.id,
                achievement_id=ach.id,
                current_rank=1,
                progress_value=progress,
            )
            db.add(ua)
            award_xp(
                db,
                user,
                ach.xp_reward,
                activity_type="achievement_unlock",
                reference_id=ach.code,
                description=f"Unlocked achievement: {ach.title}",
            )
            db.add(
                Notification(
                    user_id=user.id,
                    notification_type="achievement",
                    title=f"Achievement Unlocked: {ach.title}",
                    message=f"{ach.description} (+{ach.xp_reward} XP)",
                    link="/badges",
                )
            )
            unlocked_now.append({"code": ach.code, "title": ach.title, "xp_reward": ach.xp_reward})
    return unlocked_now


def update_challenges_progress(
    db: Session,
    user: User,
    quizzes_delta: int = 0,
    questions_delta: int = 0,
    correct_delta: int = 0,
) -> None:
    now = datetime.now(timezone.utc)
    daily_key = now.strftime("%Y-%m-%d")
    weekly_key = now.strftime("%Y-W%W")
    challenges = db.query(Challenge).all()

    for ch in challenges:
        pkey = daily_key if ch.challenge_type == "daily" else weekly_key
        delta = 0
        if ch.metric_type == "quizzes_completed":
            delta = quizzes_delta
        elif ch.metric_type == "questions_answered":
            delta = questions_delta
        elif ch.metric_type == "correct_answers":
            delta = correct_delta
        if delta <= 0:
            continue

        row = (
            db.query(UserChallengeProgress)
            .filter(
                UserChallengeProgress.user_id == user.id,
                UserChallengeProgress.challenge_id == ch.id,
                UserChallengeProgress.period_key == pkey,
            )
            .first()
        )
        if not row:
            row = UserChallengeProgress(
                user_id=user.id,
                challenge_id=ch.id,
                period_key=pkey,
                progress=0,
            )
            db.add(row)
        row.progress = min(ch.target_count, int(row.progress or 0) + delta)
        if row.progress >= ch.target_count and not row.completed:
            row.completed = True
            if not row.claimed:
                row.claimed = True
                award_xp(
                    db,
                    user,
                    ch.xp_reward,
                    activity_type="challenge_reward",
                    reference_id=f"{ch.code}:{pkey}",
                    description=f"Completed {ch.challenge_type} challenge: {ch.title}",
                )
                db.add(
                    Notification(
                        user_id=user.id,
                        notification_type="challenge",
                        title=f"Challenge Completed: {ch.title}",
                        message=f"You earned +{ch.xp_reward} XP!",
                        link="/badges",
                    )
                )


def level_progress_info(user: User) -> Dict[str, int]:
    lvl = int(user.level or 1)
    curr_floor = xp_for_level(lvl) if lvl > 1 else 0
    next_target = xp_for_level(lvl + 1)
    return {
        "level": lvl,
        "xp": int(user.xp or 0),
        "current_level_xp": curr_floor,
        "next_level_xp": next_target,
    }
