from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..core.database import get_db
from ..core.deps import get_current_user, rate_limit
from ..core.security import (
    create_access_token,
    hash_password,
    sanitize_text,
    verify_password,
)
from ..models import Notification, PasswordResetToken, User, UserPreference
from ..schemas import (
    ChangePasswordRequest,
    LoginRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    SocialAuthRequest,
)
from ..services.gamification import level_progress_info, update_user_streak

router = APIRouter(prefix="/api/auth", tags=["Authentication & Profile"])


def serialize_user(user: User) -> dict:
    prefs = user.preferences
    lp = level_progress_info(user)
    return {
        "id": user.id,
        "name": user.name,
        "username": user.username,
        "email": user.email,
        "role": user.role,
        "account_status": user.account_status,
        "avatar_emoji": user.avatar_emoji,
        "profile_image": user.profile_image,
        "bio": user.bio or "",
        "xp": user.xp,
        "level": user.level,
        "level_progress": lp,
        "streak_days": user.streak_days,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "preferences": {
            "preferred_subjects": prefs.preferred_subjects if prefs else [],
            "preferred_difficulty": prefs.preferred_difficulty if prefs else "intermediate",
            "theme": prefs.theme if prefs else "dark",
            "reminder_frequency": prefs.reminder_frequency if prefs else "daily",
            "notification_preferences": prefs.notification_preferences if prefs else {},
            "ai_provider_override": prefs.ai_provider_override if prefs else None,
        },
    }


@router.post("/register", dependencies=[Depends(rate_limit("auth_register", 20, 60))])
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = sanitize_text(payload.email, 160).lower()
    if "@" not in email or "." not in email:
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email is already registered.")

    base_username = sanitize_text(payload.username or email.split("@")[0], 50).lower()
    base_username = re.sub(r"[^a-z0-9_]", "_", base_username) or "learner"
    username = base_username
    suffix = 1
    while db.query(User).filter(User.username == username).first():
        username = f"{base_username}_{suffix}"
        suffix += 1

    role = payload.role if payload.role in ("learner", "educator") else "learner"
    user = User(
        name=sanitize_text(payload.name, 120),
        username=username,
        email=email,
        password_hash=hash_password(payload.password),
        role=role,
        avatar_emoji="🎓" if role == "learner" else "🦉",
        streak_days=1,
        last_active_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    )
    db.add(user)
    db.flush()
    db.add(
        UserPreference(
            user_id=user.id,
            preferred_subjects=payload.preferred_subjects or ["Artificial Intelligence", "Programming"],
            theme="dark",
        )
    )
    db.add(
        Notification(
            user_id=user.id,
            notification_type="welcome",
            title="Welcome to QuizFlow!",
            message="Start with an AI-generated quiz or explore adaptive challenges on your dashboard.",
            link="/explore",
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, role=user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/login", dependencies=[Depends(rate_limit("auth_login", 30, 60))])
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    ident = sanitize_text(payload.identifier, 160).lower()
    user = (
        db.query(User)
        .filter((User.email == ident) | (User.username == ident))
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password.",
        )
    if user.account_status == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Contact an administrator.",
        )
    if user.account_status == "deleted":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    update_user_streak(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, role=user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/social", dependencies=[Depends(rate_limit("auth_social", 20, 60))])
def social_auth(payload: SocialAuthRequest, db: Session = Depends(get_db)):
    """FR-003: Third-party social authentication endpoint (e.g. Google)."""
    email = sanitize_text(payload.email, 160).lower()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        base_u = re.sub(r"[^a-z0-9_]", "_", email.split("@")[0]) or "scholar"
        uname = base_u
        idx = 1
        while db.query(User).filter(User.username == uname).first():
            uname = f"{base_u}_{idx}"
            idx += 1
        user = User(
            name=sanitize_text(payload.name, 120) or "QuizFlow Scholar",
            username=uname,
            email=email,
            password_hash=hash_password(secrets.token_hex(16)),
            role="learner",
            avatar_emoji="✨",
            streak_days=1,
            last_active_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        )
        db.add(user)
        db.flush()
        db.add(UserPreference(user_id=user.id, preferred_subjects=["Artificial Intelligence"], theme="dark"))
    if user.account_status != "active":
        raise HTTPException(status_code=403, detail="Account is not active.")
    update_user_streak(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, role=user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/password-reset/request", dependencies=[Depends(rate_limit("pwd_reset", 10, 60))])
def request_password_reset(payload: PasswordResetRequest, db: Session = Depends(get_db)):
    email = sanitize_text(payload.email, 160).lower()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        return {"message": "If that email exists, a recovery verification code has been issued.", "demo_token": None}
    token_str = secrets.token_urlsafe(12)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token=token_str,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
    )
    db.commit()
    return {
        "message": "Verification token generated. Enter it below to reset your password.",
        "demo_token": token_str,
    }


@router.post("/password-reset/confirm")
def confirm_password_reset(payload: PasswordResetConfirm, db: Session = Depends(get_db)):
    row = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token == payload.token.strip(), PasswordResetToken.used == False)
        .first()
    )
    if not row:
        raise HTTPException(status_code=400, detail="Invalid or already used verification token.")
    exp = row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > exp:
        raise HTTPException(status_code=400, detail="Verification token has expired.")

    user = db.query(User).filter(User.id == row.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.password_hash = hash_password(payload.new_password)
    row.used = True
    db.commit()
    return {"message": "Password reset successfully. You can now sign in."}


@router.get("/me")
def get_me(user: User = Depends(get_current_user)):
    return serialize_user(user)


@router.put("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        user.name = sanitize_text(payload.name, 120) or user.name
    if payload.bio is not None:
        user.bio = sanitize_text(payload.bio, 500)
    if payload.avatar_emoji is not None:
        user.avatar_emoji = sanitize_text(payload.avatar_emoji, 16) or user.avatar_emoji
    if payload.profile_image is not None:
        user.profile_image = sanitize_text(payload.profile_image, 500)

    prefs = user.preferences
    if not prefs:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
    if payload.preferred_subjects is not None:
        prefs.preferred_subjects = payload.preferred_subjects[:11]
    if payload.preferred_difficulty in ("beginner", "intermediate", "advanced"):
        prefs.preferred_difficulty = payload.preferred_difficulty
    if payload.theme in ("dark", "light"):
        prefs.theme = payload.theme
    if payload.reminder_frequency in ("daily", "weekly", "off"):
        prefs.reminder_frequency = payload.reminder_frequency
    if payload.notification_preferences is not None:
        prefs.notification_preferences = payload.notification_preferences
    if payload.ai_provider_override is not None:
        prefs.ai_provider_override = sanitize_text(payload.ai_provider_override, 40) or None

    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}


@router.delete("/account")
def delete_account(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "admin":
        raise HTTPException(status_code=400, detail="Primary administrator accounts cannot self-delete.")
    user.account_status = "deleted"
    db.commit()
    return {"message": "Your account has been deactivated."}
