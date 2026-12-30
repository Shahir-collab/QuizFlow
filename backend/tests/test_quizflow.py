from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite:///./test_quizflow.db"

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

from app.core.database import Base, engine
from app.main import app
from app.services.ai_service import validate_generated_questions
from app.services.document_processor import extract_text_from_bytes


def setup_module(_module):
    db_file = Path("test_quizflow.db")
    if db_file.exists():
        db_file.unlink()
    Base.metadata.create_all(bind=engine)


def teardown_module(_module):
    engine.dispose()
    db_file = Path("test_quizflow.db")
    if db_file.exists():
        db_file.unlink()


def test_full_quizflow_platform_flows():
    with TestClient(app) as client:
        # 1. Health & Public Demo
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        demo = client.get("/api/ai/demo-preview?topic=Graph+Theory")
        assert demo.status_code == 200
        assert len(demo.json()["questions"]) == 3

        # 2. Register, Login, Password Reset & RBAC
        reg = client.post(
            "/api/auth/register",
            json={
                "name": "Test Learner",
                "email": "testlearner@quizflow.ai",
                "password": "password123",
                "role": "learner",
            },
        )
        assert reg.status_code == 200
        learner_token = reg.json()["access_token"]
        learner_headers = {"Authorization": f"Bearer {learner_token}"}

        # Non-admin blocked from admin endpoints
        adm_blocked = client.get("/api/admin/overview", headers=learner_headers)
        assert adm_blocked.status_code == 403

        # Password reset request + confirm
        pr = client.post("/api/auth/password-reset/request", json={"email": "testlearner@quizflow.ai"})
        assert pr.status_code == 200
        reset_tok = pr.json()["demo_token"]
        assert reset_tok
        pc = client.post(
            "/api/auth/password-reset/confirm",
            json={"token": reset_tok, "new_password": "newpassword123"},
        )
        assert pc.status_code == 200

        # Login with new password
        login_res = client.post(
            "/api/auth/login",
            json={"identifier": "testlearner@quizflow.ai", "password": "newpassword123"},
        )
        assert login_res.status_code == 200

        # 3. Create Custom Multi-Format Quiz (MCQ, Multi-Select, True/False, Fill Blank, Matching, Short Answer, Code)
        create_res = client.post(
            "/api/quizzes",
            headers=learner_headers,
            json={
                "title": "Comprehensive Multi-Format Assessment",
                "description": "Tests all question evaluators and negative marking",
                "topic": "Computer Science",
                "difficulty": "intermediate",
                "negative_marking": True,
                "negative_mark_value": 0.25,
                "questions": [
                    {
                        "question_text": "Which structure uses LIFO?",
                        "question_type": "mcq",
                        "options": [
                            {"option_text": "Queue", "is_correct": False},
                            {"option_text": "Stack", "is_correct": True},
                        ],
                    },
                    {
                        "question_text": "Select valid HTTP idempotent methods.",
                        "question_type": "multiple_select",
                        "options": [
                            {"option_text": "GET", "is_correct": True},
                            {"option_text": "PUT", "is_correct": True},
                            {"option_text": "POST", "is_correct": False},
                        ],
                    },
                    {
                        "question_text": "Binary search requires sorted input.",
                        "question_type": "true_false",
                        "options": [
                            {"option_text": "True", "is_correct": True},
                            {"option_text": "False", "is_correct": False},
                        ],
                    },
                    {
                        "question_text": "Fill in the blank: Big-O of binary search is O(____).",
                        "question_type": "fill_blank",
                        "metadata_json": {"accepted_answers": ["log n", "logn"]},
                        "options": [],
                    },
                    {
                        "question_text": "Match protocols to ports.",
                        "question_type": "matching",
                        "options": [
                            {"option_text": "HTTP", "is_correct": True, "match_pair_text": "80"},
                            {"option_text": "HTTPS", "is_correct": True, "match_pair_text": "443"},
                        ],
                    },
                    {
                        "question_text": "What does `len([1, 2, 3])` output?",
                        "question_type": "code_based",
                        "code_snippet": "print(len([1, 2, 3]))",
                        "code_language": "python",
                        "options": [
                            {"option_text": "3", "is_correct": True},
                            {"option_text": "2", "is_correct": False},
                        ],
                    },
                ],
            },
        )
        assert create_res.status_code == 200
        quiz_id = create_res.json()["id"]

        # Play & Submit Quiz
        play_data = client.get(f"/api/attempts/play/{quiz_id}", headers=learner_headers).json()
        qs = play_data["questions"]
        assert len(qs) == 6

        # Build exact answers for first 5, intentionally wrong on #6 to verify negative marking
        answers_payload = []
        for q in qs:
            qt = q["question_type"]
            if qt == "mcq":
                opt = next(o for o in q["options"] if o["option_text"] == "Stack")
                answers_payload.append({"question_id": q["id"], "answer": opt["id"]})
            elif qt == "multiple_select":
                ids = [o["id"] for o in q["options"] if o["option_text"] in ("GET", "PUT")]
                answers_payload.append({"question_id": q["id"], "answer": ids})
            elif qt == "true_false":
                opt = next(o for o in q["options"] if o["option_text"] == "True")
                answers_payload.append({"question_id": q["id"], "answer": opt["id"]})
            elif qt == "fill_blank":
                answers_payload.append({"question_id": q["id"], "answer": "log n"})
            elif qt == "matching":
                answers_payload.append({"question_id": q["id"], "answer": {"HTTP": "80", "HTTPS": "443"}})
            elif qt == "code_based":
                opt = next(o for o in q["options"] if o["option_text"] == "2")  # wrong answer
                answers_payload.append({"question_id": q["id"], "answer": opt["id"]})

        sub = client.post(
            f"/api/attempts/submit/{quiz_id}",
            headers=learner_headers,
            json={"answers": answers_payload, "time_taken_seconds": 90},
        )
        assert sub.status_code == 200
        res_json = sub.json()
        assert res_json["correct_count"] == 5
        assert res_json["incorrect_count"] == 1
        assert res_json["score"] == 4.75  # 5.0 - 0.25 negative mark
        assert res_json["xp_earned"] > 0

        # 4. Document Upload + Grounded AI Quiz Generation + AI Tutor
        up = client.post(
            "/api/ai/upload-document",
            headers=learner_headers,
            files={
                "file": (
                    "transformers_notes.txt",
                    b"Attention mechanisms allow Transformers to weigh token relevance dynamically. "
                    b"Positional encoding injects sequence order into token embeddings cleanly. "
                    b"Layer normalization stabilizes deep neural network training across batches.",
                    "text/plain",
                )
            },
        )
        assert up.status_code == 200
        doc_id = up.json()["document_id"]

        gen = client.post(
            "/api/ai/generate-quiz",
            headers=learner_headers,
            json={
                "topic": "Transformers",
                "difficulty": "intermediate",
                "question_count": 3,
                "question_types": ["mcq", "true_false", "fill_blank"],
                "document_id": doc_id,
            },
        )
        assert gen.status_code == 200
        assert len(gen.json()["questions"]) == 3

        gen_topic = client.post(
            "/api/ai/generate-quiz",
            headers=learner_headers,
            json={
                "topic": "Vector Search",
                "difficulty": "intermediate",
                "question_count": 6,
                "question_types": ["mcq", "true_false"],
            },
        )
        assert gen_topic.status_code == 200
        assert len(gen_topic.json()["questions"]) == 6

        tutor = client.post(
            "/api/ai/tutor",
            headers=learner_headers,
            json={
                "quiz_id": quiz_id,
                "question_text": "Why does binary search require sorted input?",
                "explanation": "Sorted order lets us discard half the search space at each step.",
                "user_message": "Give me a beginner analogy",
                "level": "beginner",
                "mode": "explain",
            },
        )
        assert tutor.status_code == 200
        assert "reply" in tutor.json()

        # 5. Analytics, Export, Badges, Leaderboards
        perf = client.get("/api/analytics/performance", headers=learner_headers)
        assert perf.status_code == 200
        assert perf.json()["kpis"]["total_quizzes"] == 1

        csv_resp = client.get("/api/analytics/export", headers=learner_headers)
        assert csv_resp.status_code == 200
        assert "Attempt ID" in csv_resp.text

        # 6. Multiplayer Room + WebSocket Live Scoring
        room_res = client.post(
            "/api/multiplayer/rooms",
            headers=learner_headers,
            json={"quiz_id": quiz_id, "max_players": 10},
        )
        assert room_res.status_code == 200
        code = room_res.json()["room_code"]
        assert room_res.json()["qr_code_uri"].startswith("data:image/svg+xml;base64,")

        start_res = client.post(f"/api/multiplayer/rooms/{code}/start", headers=learner_headers)
        assert start_res.status_code == 200
        assert start_res.json()["room_status"] == "in_progress"

        with client.websocket_connect(f"/ws/multiplayer/{code}?token={learner_token}") as ws:
            initial_msg = ws.receive_json()
            assert initial_msg["type"] == "room_state"
            cq = initial_msg["data"]["current_question"]
            correct_opt = next(o for o in cq["options"] if o["option_text"] == "Stack")
            ws.send_json({"type": "submit_answer", "question_id": cq["id"], "answer": correct_opt["id"], "time_left": 20})
            fb = ws.receive_json()
            assert fb["type"] == "answer_feedback"
            assert fb["is_correct"] is True
            assert fb["points_gained"] >= 100

        # 7. Admin Login & Overview
        adm_login = client.post(
            "/api/auth/login",
            json={"identifier": "admin@quizflow.ai", "password": "admin123"},
        )
        assert adm_login.status_code == 200
        adm_headers = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}
        ov = client.get("/api/admin/overview", headers=adm_headers)
        assert ov.status_code == 200
        assert ov.json()["total_users"] >= 5


def test_question_validation_and_document_errors():
    raw = [
        {"question_text": "Too short", "question_type": "mcq", "options": []},
        {
            "question_text": "Valid question about algorithms?",
            "question_type": "mcq",
            "options": [
                {"option_text": "A", "is_correct": True},
                {"option_text": "B", "is_correct": False},
            ],
        },
        {
            "question_text": "Valid question about algorithms?",
            "question_type": "mcq",
            "options": [
                {"option_text": "A", "is_correct": True},
                {"option_text": "B", "is_correct": False},
            ],
        },
        {
            "question_text": "Missing correct option question?",
            "question_type": "mcq",
            "options": [
                {"option_text": "A", "is_correct": False},
                {"option_text": "B", "is_correct": False},
            ],
        },
    ]
    valid, warnings = validate_generated_questions(raw)
    assert len(valid) == 1
    assert len(warnings) == 3

    try:
        extract_text_from_bytes("malware.exe", b"binary")
        assert False, "Expected ValueError for unsupported file"
    except ValueError as exc:
        assert "Unsupported file format" in str(exc)
