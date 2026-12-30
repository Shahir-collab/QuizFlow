from __future__ import annotations

import base64
import io
import random
import string
from datetime import datetime, timezone
from typing import Dict, List, Set

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session, joinedload

from ..core.database import SessionLocal, get_db
from ..core.deps import get_current_user
from ..core.security import decode_access_token, sanitize_text
from ..models import (
    MultiplayerParticipant,
    MultiplayerRoom,
    Question,
    Quiz,
    User,
)
from ..schemas import MultiplayerCreateRequest, MultiplayerJoinRequest
from ..services.gamification import award_xp
from ..services.scoring import evaluate_question_answer

router = APIRouter(tags=["Multiplayer Live Quiz Arena"])


class RoomConnectionManager:
    def __init__(self) -> None:
        self.rooms: Dict[str, Set[WebSocket]] = {}

    async def connect(self, room_code: str, ws: WebSocket) -> None:
        await ws.accept()
        self.rooms.setdefault(room_code, set()).add(ws)

    def disconnect(self, room_code: str, ws: WebSocket) -> None:
        if room_code in self.rooms:
            self.rooms[room_code].discard(ws)
            if not self.rooms[room_code]:
                self.rooms.pop(room_code, None)

    async def broadcast(self, room_code: str, payload: dict) -> None:
        sockets = list(self.rooms.get(room_code, set()))
        dead = []
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(room_code, ws)


ws_manager = RoomConnectionManager()


def _generate_room_code(db: Session) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(25):
        code = "".join(random.choices(alphabet, k=6))
        if not db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == code).first():
            return code
    return "".join(random.choices(alphabet, k=8))


def _make_qr_data_uri(join_url: str) -> str:
    img = qrcode.make(join_url, image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def serialize_room_state(db: Session, room: MultiplayerRoom) -> dict:
    participants = (
        db.query(MultiplayerParticipant)
        .filter(MultiplayerParticipant.room_id == room.id)
        .order_by(MultiplayerParticipant.score.desc(), MultiplayerParticipant.joined_at.asc())
        .all()
    )
    for idx, p in enumerate(participants, start=1):
        p.rank = idx

    quiz = (
        db.query(Quiz)
        .options(joinedload(Quiz.questions).joinedload(Question.options))
        .filter(Quiz.id == room.quiz_id)
        .first()
    )
    questions = quiz.questions if quiz else []
    current_question = None
    if room.room_status == "in_progress" and 0 <= room.current_question_index < len(questions):
        q = questions[room.current_question_index]
        current_question = {
            "id": q.id,
            "index": room.current_question_index,
            "total": len(questions),
            "question_text": q.question_text,
            "question_type": q.question_type,
            "code_snippet": q.code_snippet,
            "media_url": q.media_url,
            "options": [
                {"id": o.id, "option_text": o.option_text, "match_pair_text": o.match_pair_text}
                for o in q.options
            ],
        }

    return {
        "room_id": room.id,
        "room_code": room.room_code,
        "title": room.title,
        "host_id": room.host_id,
        "quiz_id": room.quiz_id,
        "quiz_title": quiz.title if quiz else "",
        "room_status": room.room_status,
        "max_players": room.max_players,
        "is_private": room.is_private,
        "current_question_index": room.current_question_index,
        "total_questions": len(questions),
        "settings": room.settings_json,
        "qr_code_uri": _make_qr_data_uri(f"http://localhost:5173/multiplayer/{room.room_code}"),
        "current_question": current_question,
        "participants": [
            {
                "id": p.id,
                "user_id": p.user_id,
                "display_name": p.display_name,
                "avatar_emoji": p.avatar_emoji,
                "score": p.score,
                "correct_count": p.correct_count,
                "streak": p.streak,
                "rank": p.rank,
                "is_connected": p.is_connected,
            }
            for p in participants
        ],
    }


@router.get("/api/multiplayer/rooms")
def list_active_rooms(db: Session = Depends(get_db)):
    rooms = (
        db.query(MultiplayerRoom)
        .filter(MultiplayerRoom.room_status.in_(["waiting", "in_progress"]), MultiplayerRoom.is_private == False)
        .order_by(MultiplayerRoom.created_at.desc())
        .limit(12)
        .all()
    )
    return [serialize_room_state(db, r) for r in rooms]


@router.post("/api/multiplayer/rooms")
def create_room(
    payload: MultiplayerCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == payload.quiz_id).first()
    if not quiz or not quiz.questions:
        raise HTTPException(status_code=404, detail="Quiz not found or has no questions.")

    code = _generate_room_code(db)
    room = MultiplayerRoom(
        room_code=code,
        host_id=user.id,
        quiz_id=quiz.id,
        title=sanitize_text(payload.title, 160) or quiz.title,
        max_players=payload.max_players,
        is_private=payload.is_private,
        settings_json={"seconds_per_question": payload.seconds_per_question, "speed_bonus": True},
    )
    db.add(room)
    db.flush()
    db.add(
        MultiplayerParticipant(
            room_id=room.id,
            user_id=user.id,
            display_name=user.name,
            avatar_emoji=user.avatar_emoji or "👑",
        )
    )
    db.commit()
    db.refresh(room)
    return serialize_room_state(db, room)


@router.get("/api/multiplayer/rooms/{room_code}")
def get_room(room_code: str, db: Session = Depends(get_db)):
    room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == room_code.upper()).first()
    if not room:
        raise HTTPException(status_code=404, detail="Multiplayer room not found.")
    return serialize_room_state(db, room)


@router.post("/api/multiplayer/rooms/{room_code}/join")
async def join_room(
    room_code: str,
    payload: MultiplayerJoinRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == room_code.upper()).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room code not found.")
    if room.room_status == "finished":
        raise HTTPException(status_code=400, detail="This multiplayer session has already ended.")

    existing = (
        db.query(MultiplayerParticipant)
        .filter(MultiplayerParticipant.room_id == room.id, MultiplayerParticipant.user_id == user.id)
        .first()
    )
    if existing:
        existing.is_connected = True
    else:
        count = db.query(MultiplayerParticipant).filter(MultiplayerParticipant.room_id == room.id).count()
        if count >= room.max_players:
            raise HTTPException(status_code=400, detail="Room is full.")
        emojis = ["🦁", "🐸", "🦋", "🦊", "🦉", "🐼", "🐯", "🦄"]
        db.add(
            MultiplayerParticipant(
                room_id=room.id,
                user_id=user.id,
                display_name=sanitize_text(payload.display_name, 80) or user.name,
                avatar_emoji=payload.avatar_emoji or user.avatar_emoji or random.choice(emojis),
            )
        )
    db.commit()
    state = serialize_room_state(db, room)
    await ws_manager.broadcast(room.room_code, {"type": "room_state", "data": state})
    return state


@router.post("/api/multiplayer/rooms/{room_code}/start")
async def start_room(
    room_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == room_code.upper()).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found.")
    if room.host_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the room host can start the session.")

    room.room_status = "in_progress"
    room.current_question_index = 0
    db.commit()
    state = serialize_room_state(db, room)
    await ws_manager.broadcast(room.room_code, {"type": "room_state", "data": state})
    return state


@router.post("/api/multiplayer/rooms/{room_code}/next")
async def next_question(
    room_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == room_code.upper()).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found.")
    if room.host_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the host can advance questions.")

    total_q = db.query(Question).filter(Question.quiz_id == room.quiz_id).count()
    if room.current_question_index + 1 >= total_q:
        room.room_status = "finished"
        room.ended_at = datetime.now(timezone.utc)
        # Award XP to participants
        parts = (
            db.query(MultiplayerParticipant)
            .filter(MultiplayerParticipant.room_id == room.id)
            .order_by(MultiplayerParticipant.score.desc())
            .all()
        )
        for idx, p in enumerate(parts, start=1):
            p.rank = idx
            u = db.query(User).filter(User.id == p.user_id).first()
            if u:
                bonus = 100 if idx == 1 else (60 if idx <= 3 else 30)
                award_xp(
                    db,
                    u,
                    bonus,
                    activity_type="multiplayer_session",
                    reference_id=f"room:{room.id}",
                    description=f"Placed #{idx} in multiplayer room {room.room_code}",
                )
    else:
        room.current_question_index += 1

    db.commit()
    state = serialize_room_state(db, room)
    await ws_manager.broadcast(room.room_code, {"type": "room_state", "data": state})
    return state


@router.post("/api/multiplayer/rooms/{room_code}/end")
async def end_room(
    room_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == room_code.upper()).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found.")
    if room.host_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the host can end the session.")
    room.room_status = "finished"
    room.ended_at = datetime.now(timezone.utc)
    db.commit()
    state = serialize_room_state(db, room)
    await ws_manager.broadcast(room.room_code, {"type": "room_state", "data": state})
    return state


@router.delete("/api/multiplayer/rooms/{room_code}/kick/{participant_user_id}")
async def kick_participant(
    room_code: str,
    participant_user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == room_code.upper()).first()
    if not room or (room.host_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=403, detail="Unauthorized.")
    if participant_user_id == room.host_id:
        raise HTTPException(status_code=400, detail="Host cannot be removed.")
    part = (
        db.query(MultiplayerParticipant)
        .filter(
            MultiplayerParticipant.room_id == room.id,
            MultiplayerParticipant.user_id == participant_user_id,
        )
        .first()
    )
    if part:
        db.delete(part)
        db.commit()
    state = serialize_room_state(db, room)
    await ws_manager.broadcast(room.room_code, {"type": "room_state", "data": state})
    return state


@router.websocket("/ws/multiplayer/{room_code}")
async def multiplayer_websocket(websocket: WebSocket, room_code: str):
    code = room_code.upper()
    token = websocket.query_params.get("token")
    payload = decode_access_token(token) if token else None
    user_id = int(payload["sub"]) if payload and payload.get("sub") else None

    await ws_manager.connect(code, websocket)
    db = SessionLocal()
    try:
        room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == code).first()
        if not room:
            await websocket.send_json({"type": "error", "message": "Room not found"})
            await websocket.close()
            return

        if user_id:
            part = (
                db.query(MultiplayerParticipant)
                .filter(MultiplayerParticipant.room_id == room.id, MultiplayerParticipant.user_id == user_id)
                .first()
            )
            if part:
                part.is_connected = True
                db.commit()

        await websocket.send_json({"type": "room_state", "data": serialize_room_state(db, room)})

        while True:
            msg = await websocket.receive_json()
            action = msg.get("type")
            db.expire_all()
            room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == code).first()
            if not room:
                break

            if action == "submit_answer" and user_id and room.room_status == "in_progress":
                question_id = int(msg.get("question_id", 0))
                answer = msg.get("answer")
                time_left = float(msg.get("time_left", 10))
                q = (
                    db.query(Question)
                    .options(joinedload(Question.options))
                    .filter(Question.id == question_id, Question.quiz_id == room.quiz_id)
                    .first()
                )
                part = (
                    db.query(MultiplayerParticipant)
                    .filter(MultiplayerParticipant.room_id == room.id, MultiplayerParticipant.user_id == user_id)
                    .first()
                )
                if q and part:
                    is_corr, _, _, _ = evaluate_question_answer(q, answer)
                    gained = 0
                    if is_corr:
                        part.correct_count += 1
                        part.streak += 1
                        gained = int(100 + max(0, time_left) * 5 + part.streak * 15)
                        part.score += gained
                    else:
                        part.streak = 0
                    db.commit()
                    await websocket.send_json({
                        "type": "answer_feedback",
                        "is_correct": is_corr,
                        "points_gained": gained,
                        "explanation": q.explanation or "",
                    })
                    state = serialize_room_state(db, room)
                    await ws_manager.broadcast(code, {"type": "room_state", "data": state})

            elif action == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        ws_manager.disconnect(code, websocket)
        if user_id:
            room = db.query(MultiplayerRoom).filter(MultiplayerRoom.room_code == code).first()
            if room:
                part = (
                    db.query(MultiplayerParticipant)
                    .filter(MultiplayerParticipant.room_id == room.id, MultiplayerParticipant.user_id == user_id)
                    .first()
                )
                if part:
                    part.is_connected = False
                    db.commit()
                    await ws_manager.broadcast(code, {"type": "room_state", "data": serialize_room_state(db, room)})
        db.close()
