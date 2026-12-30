# QuizFlow — AI-Powered Interactive Quiz & Adaptive Learning Platform

QuizFlow is a full-stack web application built with **React + TypeScript + Tailwind CSS + Recharts** on the frontend and **FastAPI + SQLAlchemy + WebSockets** on the backend, styled in the **Midnight Academia** design system.

## Quick Start

### 1. Start the Backend API (Port 8000)
```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

### 2. Start the Frontend Dev Server (Port 5173)
```powershell
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser.

### Demo Accounts (Seeded Automatically)
| Role | Email | Password |
|---|---|---|
| Learner | `alex@quizflow.ai` | `learner123` |
| Educator | `educator@quizflow.ai` | `educator123` |
| Administrator | `admin@quizflow.ai` | `admin123` |

## Optional Environment Configuration
Copy `.env.example` to `.env` to configure:
- `DATABASE_URL` (defaults to local SQLite `quizflow.db`; supports PostgreSQL)
- `REDIS_URL` (optional; falls back to in-memory cache and rate-limiter)
- `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `GROQ_API_KEY` (optional; falls back to built-in grounded NLP synthesis engine)
