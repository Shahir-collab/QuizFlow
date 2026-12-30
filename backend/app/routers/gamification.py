from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.deps import get_current_user
from ..models import (
    Achievement,
    Category,
    Challenge,
    Friendship,
    Notification,
    Quiz,
    QuizAttempt,
    User,
    UserAchievement,
    UserChallengeProgress,
    XPTransaction,
)

router = APIRouter(prefix="/api/community", tags=["Gamification, Leaderboards, Friends & Notifications"])


@router.get("/badges")
def get_badges_and_challenges(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    achievements = db.query(Achievement).all()
    unlocked_map = {
        ua.achievement_id: ua
        for ua in db.query(UserAchievement).filter(UserAchievement.user_id == user.id).all()
    }
    badges = []
    for a in achievements:
        ua = unlocked_map.get(a.id)
        badges.append({
            "id": a.id,
            "code": a.code,
            "title": a.title,
            "description": a.description,
            "category": a.category,
            "icon": a.icon,
            "xp_reward": a.xp_reward,
            "max_rank": a.max_rank,
            "unlocked": ua is not None,
            "current_rank": ua.current_rank if ua else 0,
            "progress_value": ua.progress_value if ua else 0,
            "unlocked_at": ua.unlocked_at.isoformat() if ua and ua.unlocked_at else None,
        })

    now = datetime.now(timezone.utc)
    daily_key = now.strftime("%Y-%m-%d")
    weekly_key = now.strftime("%Y-W%W")
    challenges = db.query(Challenge).all()
    prog_rows = {
        (r.challenge_id, r.period_key): r
        for r in db.query(UserChallengeProgress).filter(UserChallengeProgress.user_id == user.id).all()
    }
    challenge_list = []
    for ch in challenges:
        pkey = daily_key if ch.challenge_type == "daily" else weekly_key
        pr = prog_rows.get((ch.id, pkey))
        challenge_list.append({
            "id": ch.id,
            "code": ch.code,
            "title": ch.title,
            "description": ch.description,
            "challenge_type": ch.challenge_type,
            "target_count": ch.target_count,
            "xp_reward": ch.xp_reward,
            "progress": pr.progress if pr else 0,
            "completed": pr.completed if pr else False,
        })

    xp_history = (
        db.query(XPTransaction)
        .filter(XPTransaction.user_id == user.id)
        .order_by(XPTransaction.created_at.desc())
        .limit(25)
        .all()
    )
    return {
        "badges": badges,
        "challenges": challenge_list,
        "xp_history": [
            {
                "id": t.id,
                "xp_amount": t.xp_amount,
                "activity_type": t.activity_type,
                "description": t.description,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in xp_history
        ],
    }


@router.get("/leaderboard")
def get_leaderboard(
    scope: str = Query(default="global"),  # global, friends, weekly, monthly, subject
    category_id: Optional[int] = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    friend_ids = {user.id}
    if scope == "friends":
        rows = (
            db.query(Friendship)
            .filter(
                Friendship.status == "accepted",
                or_(Friendship.requester_id == user.id, Friendship.addressee_id == user.id),
            )
            .all()
        )
        for r in rows:
            friend_ids.add(r.requester_id)
            friend_ids.add(r.addressee_id)

    users = db.query(User).filter(User.account_status == "active").all()
    if scope == "friends":
        users = [u for u in users if u.id in friend_ids]

    entries = []
    if scope in ("weekly", "monthly"):
        days = 7 if scope == "weekly" else 30
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        for u in users:
            period_xp = sum(
                t.xp_amount
                for t in db.query(XPTransaction)
                .filter(XPTransaction.user_id == u.id, XPTransaction.created_at >= cutoff)
                .all()
            )
            badge_count = db.query(UserAchievement).filter(UserAchievement.user_id == u.id).count()
            entries.append({
                "user_id": u.id,
                "name": u.name,
                "username": u.username,
                "avatar_emoji": u.avatar_emoji,
                "level": u.level,
                "streak_days": u.streak_days,
                "badge_count": badge_count,
                "score": period_xp,
                "is_me": u.id == user.id,
            })
    elif scope == "subject" and category_id:
        for u in users:
            attempts = (
                db.query(QuizAttempt)
                .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
                .filter(QuizAttempt.user_id == u.id, Quiz.category_id == category_id)
                .all()
            )
            if not attempts:
                continue
            subj_xp = sum(a.xp_earned for a in attempts)
            badge_count = db.query(UserAchievement).filter(UserAchievement.user_id == u.id).count()
            entries.append({
                "user_id": u.id,
                "name": u.name,
                "username": u.username,
                "avatar_emoji": u.avatar_emoji,
                "level": u.level,
                "streak_days": u.streak_days,
                "badge_count": badge_count,
                "score": subj_xp,
                "is_me": u.id == user.id,
            })
    else:
        for u in users:
            badge_count = db.query(UserAchievement).filter(UserAchievement.user_id == u.id).count()
            entries.append({
                "user_id": u.id,
                "name": u.name,
                "username": u.username,
                "avatar_emoji": u.avatar_emoji,
                "level": u.level,
                "streak_days": u.streak_days,
                "badge_count": badge_count,
                "score": u.xp,
                "is_me": u.id == user.id,
            })

    # Tie-breaker: higher score, then higher level, then streak_days (Business Rule #11)
    entries.sort(key=lambda e: (e["score"], e["level"], e["streak_days"]), reverse=True)
    for idx, e in enumerate(entries, start=1):
        e["rank"] = idx
    return entries


@router.get("/friends")
def list_friends(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Friendship)
        .filter(or_(Friendship.requester_id == user.id, Friendship.addressee_id == user.id))
        .all()
    )
    accepted = []
    incoming_requests = []
    outgoing_ids = set()
    connected_ids = {user.id}

    for r in rows:
        other_id = r.addressee_id if r.requester_id == user.id else r.requester_id
        connected_ids.add(other_id)
        other = db.query(User).filter(User.id == other_id).first()
        if not other:
            continue
        info = {
            "friendship_id": r.id,
            "user_id": other.id,
            "name": other.name,
            "username": other.username,
            "avatar_emoji": other.avatar_emoji,
            "xp": other.xp,
            "level": other.level,
            "streak_days": other.streak_days,
        }
        if r.status == "accepted":
            accepted.append(info)
        elif r.status == "pending" and r.addressee_id == user.id:
            incoming_requests.append(info)
        elif r.status == "pending" and r.requester_id == user.id:
            outgoing_ids.add(other.id)

    suggestions = [
        {
            "user_id": u.id,
            "name": u.name,
            "username": u.username,
            "avatar_emoji": u.avatar_emoji,
            "xp": u.xp,
            "level": u.level,
        }
        for u in db.query(User).filter(User.account_status == "active").limit(15).all()
        if u.id not in connected_ids
    ]
    return {
        "friends": accepted,
        "incoming_requests": incoming_requests,
        "suggestions": suggestions[:6],
    }


@router.post("/friends/request/{target_user_id}")
def send_friend_request(
    target_user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot add yourself as a friend.")
    target = db.query(User).filter(User.id == target_user_id, User.account_status == "active").first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    existing = (
        db.query(Friendship)
        .filter(
            or_(
                (Friendship.requester_id == user.id) & (Friendship.addressee_id == target_user_id),
                (Friendship.requester_id == target_user_id) & (Friendship.addressee_id == user.id),
            )
        )
        .first()
    )
    if existing:
        return {"message": f"Friendship already {existing.status}.", "status": existing.status}

    db.add(Friendship(requester_id=user.id, addressee_id=target_user_id, status="pending"))
    db.add(
        Notification(
            user_id=target_user_id,
            notification_type="social",
            title="New Friend Request",
            message=f"{user.name} (@{user.username}) sent you a friend request.",
            link="/leaderboard",
        )
    )
    db.commit()
    return {"message": "Friend request sent.", "status": "pending"}


@router.post("/friends/respond/{friendship_id}")
def respond_friend_request(
    friendship_id: int,
    accept: bool = True,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.query(Friendship).filter(Friendship.id == friendship_id).first()
    if not row or row.addressee_id != user.id:
        raise HTTPException(status_code=404, detail="Friend request not found.")
    row.status = "accepted" if accept else "declined"
    db.commit()
    return {"status": row.status}


@router.get("/notifications")
def list_notifications(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(40)
        .all()
    )
    unread_count = sum(1 for r in rows if not r.is_read)
    return {
        "unread_count": unread_count,
        "items": [
            {
                "id": r.id,
                "notification_type": r.notification_type,
                "title": r.title,
                "message": r.message,
                "link": r.link,
                "is_read": r.is_read,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read == False).update(
        {"is_read": True}
    )
    db.commit()
    return {"message": "All notifications marked as read."}
