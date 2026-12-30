from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.deps import require_admin
from ..core.security import sanitize_text
from ..models import (
    Achievement,
    AuditLog,
    Category,
    ContentReport,
    MultiplayerRoom,
    PlatformSetting,
    Quiz,
    QuizAttempt,
    User,
)
from ..schemas import AchievementInput, CategoryInput, SettingUpdateInput

router = APIRouter(prefix="/api/admin", tags=["Administration"])


def _log_action(db: Session, actor_id: int, action: str, target_type: str, target_id: str, details: dict):
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details_json=details,
        )
    )


@router.get("/overview")
def admin_overview(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return {
        "total_users": db.query(User).count(),
        "active_users": db.query(User).filter(User.account_status == "active").count(),
        "published_quizzes": db.query(Quiz).filter(Quiz.is_published == True).count(),
        "total_attempts": db.query(QuizAttempt).count(),
        "multiplayer_sessions": db.query(MultiplayerRoom).count(),
        "open_reports": db.query(ContentReport).filter(ContentReport.status == "open").count(),
    }


@router.get("/users")
def admin_list_users(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "name": u.name,
            "username": u.username,
            "email": u.email,
            "role": u.role,
            "account_status": u.account_status,
            "xp": u.xp,
            "level": u.level,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.patch("/users/{user_id}")
def admin_update_user(
    user_id: int,
    role: str | None = None,
    account_status: str | None = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id and account_status == "suspended":
        raise HTTPException(status_code=400, detail="Cannot suspend your own admin account.")

    changes = {}
    if role in ("learner", "educator", "admin"):
        target.role = role
        changes["role"] = role
    if account_status in ("active", "suspended"):
        target.account_status = account_status
        changes["account_status"] = account_status

    _log_action(db, admin.id, "update_user", "user", str(user_id), changes)
    db.commit()
    return {"id": target.id, "role": target.role, "account_status": target.account_status}


@router.get("/quizzes")
def admin_list_quizzes(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    quizzes = (
        db.query(Quiz)
        .options(joinedload(Quiz.creator), joinedload(Quiz.category), joinedload(Quiz.questions))
        .order_by(Quiz.created_at.desc())
        .all()
    )
    return [
        {
            "id": q.id,
            "title": q.title,
            "creator": q.creator.username if q.creator else "",
            "category": q.category.name if q.category else "General",
            "visibility": q.visibility,
            "moderation_status": q.moderation_status,
            "is_published": q.is_published,
            "question_count": len(q.questions),
            "play_count": q.play_count,
        }
        for q in quizzes
    ]


@router.patch("/quizzes/{quiz_id}/moderate")
def admin_moderate_quiz(
    quiz_id: int,
    status: str,  # approved, rejected
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if status not in ("approved", "rejected", "pending"):
        raise HTTPException(status_code=400, detail="Invalid moderation status.")
    quiz.moderation_status = status
    if status == "rejected":
        quiz.is_published = False
    _log_action(db, admin.id, "moderate_quiz", "quiz", str(quiz_id), {"status": status})
    db.commit()
    return {"id": quiz.id, "moderation_status": quiz.moderation_status}


@router.get("/reports")
def admin_list_reports(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    reports = db.query(ContentReport).order_by(ContentReport.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "quiz_id": r.quiz_id,
            "reason": r.reason,
            "details": r.details,
            "status": r.status,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in reports
    ]


@router.patch("/reports/{report_id}")
def admin_resolve_report(
    report_id: int,
    status: str,  # resolved, dismissed
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rep = db.query(ContentReport).filter(ContentReport.id == report_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found.")
    rep.status = status if status in ("resolved", "dismissed", "reviewed") else "resolved"
    rep.resolved_by = admin.id
    _log_action(db, admin.id, "resolve_report", "report", str(report_id), {"status": rep.status})
    db.commit()
    return {"id": rep.id, "status": rep.status}


@router.post("/categories")
def admin_create_category(
    payload: CategoryInput,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    name = sanitize_text(payload.name, 80)
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    if db.query(Category).filter((Category.name == name) | (Category.slug == slug)).first():
        raise HTTPException(status_code=409, detail="Category already exists.")
    cat = Category(
        name=name,
        slug=slug,
        description=sanitize_text(payload.description, 400),
        icon=payload.icon,
        color=payload.color,
    )
    db.add(cat)
    db.flush()
    _log_action(db, admin.id, "create_category", "category", str(cat.id), {"name": name})
    db.commit()
    return {"id": cat.id, "name": cat.name, "slug": cat.slug, "color": cat.color}


@router.delete("/categories/{category_id}")
def admin_delete_category(
    category_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.query(Category).filter(Category.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found.")
    _log_action(db, admin.id, "delete_category", "category", str(category_id), {"name": cat.name})
    db.delete(cat)
    db.commit()
    return {"message": "Category removed."}


@router.post("/achievements")
def admin_create_achievement(
    payload: AchievementInput,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(Achievement).filter(Achievement.code == payload.code).first():
        raise HTTPException(status_code=409, detail="Achievement code already exists.")
    ach = Achievement(
        code=sanitize_text(payload.code, 60),
        title=sanitize_text(payload.title, 120),
        description=sanitize_text(payload.description, 400),
        category=payload.category,
        icon=payload.icon,
        xp_reward=payload.xp_reward,
        max_rank=payload.max_rank,
    )
    db.add(ach)
    db.flush()
    _log_action(db, admin.id, "create_achievement", "achievement", str(ach.id), {"code": ach.code})
    db.commit()
    return {"id": ach.id, "code": ach.code, "title": ach.title}


@router.get("/settings")
def admin_get_settings(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(PlatformSetting).all()
    return [
        {"key": r.key, "value_json": r.value_json, "description": r.description}
        for r in rows
    ]


@router.put("/settings/{key}")
def admin_update_setting(
    key: str,
    payload: SettingUpdateInput,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.query(PlatformSetting).filter(PlatformSetting.key == key).first()
    if not row:
        row = PlatformSetting(key=key, value_json=payload.value_json, description=payload.description)
        db.add(row)
    else:
        row.value_json = payload.value_json
        if payload.description is not None:
            row.description = payload.description
    _log_action(db, admin.id, "update_setting", "setting", key, {"value": payload.value_json})
    db.commit()
    return {"key": row.key, "value_json": row.value_json}


@router.get("/audit-logs")
def admin_audit_logs(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return [
        {
            "id": l.id,
            "actor_id": l.actor_id,
            "action": l.action,
            "target_type": l.target_type,
            "target_id": l.target_id,
            "details": l.details_json,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]
