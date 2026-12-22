# Smart Career & Exam Preparation Manager

AI-powered 30-day study, exam, and job-application tracking platform for Bangladesh Bank IT / BCS preparation.

## Stack
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + Recharts
- **Backend:** Python FastAPI + SQLAlchemy + SQLite (configurable to PostgreSQL/MySQL)
- **AI:** Configurable LLM provider (OpenAI-compatible / Claude) via environment variables; graceful fallback when no key is set
- **Scheduler:** APScheduler (9:00 PM Asia/Dhaka daily exam generation)

## Project Structure
```
Porasuna/
  backend/
    app/
      api/          # FastAPI routers
      core/         # config, security, deps
      db/           # session, base, init/seed
      models/       # SQLAlchemy models
      schemas/      # Pydantic schemas
      services/     # business logic (planner, exam, ai, pdf, jobs, analytics)
      tasks/        # scheduler jobs
      data/         # seed syllabus/question data
    uploads/        # uploaded PDFs
    requirements.txt
    .env.example
    run.py
  frontend/
    src/
      components/   # reusable UI
      pages/        # route pages
      layouts/      # app layout
      lib/          # api client, utils
      hooks/        # shared hooks
      context/      # auth/settings context
      types/        # TS types
      styles/       # global css
    package.json
    vite.config.ts
    .env.example
  README.md
```

## Prerequisites (Windows 11)
- Python 3.10+ (https://www.python.org/downloads/) — check "Add to PATH"
- Node.js 18+ (https://nodejs.org/)

## Setup & Run (Visual Studio Code)

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# (optional) edit .env to set AI_API_KEY, AI_PROVIDER, etc.
python run.py
```
Backend runs at http://localhost:8000 (API docs: http://localhost:8000/docs).

### 2. Frontend (new terminal)
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
Frontend runs at http://localhost:5173.

### 3. First Login
- Use the account provisioned for your deployment. Do not hardcode or display credentials in the frontend; change your password in Settings after signing in.

## Configuration (.env)
See `backend/.env.example`. Key options:
- `DATABASE_URL` — default SQLite `sqlite:///./app.db`; set to PostgreSQL/MySQL URL to switch
- `AI_PROVIDER` — `openai` | `anthropic` | `none` (default `none`, uses built-in question bank/generator)
- `AI_API_KEY` — your API key (never committed)
- `AI_MODEL` — model name
- `TZ` — `Asia/Dhaka`

## Features
- 30-day adaptive study planner (respects job/sleep schedule, auto-rebalances missed sessions)
- Bangladesh Bank + BCS + Cloud IT Solution syllabus manager with progress tracking
- Daily 9:00 PM (Asia/Dhaka) auto exam generation with 60-min timer, autosave, auto-submit
- 10 full-length 100-mark model tests with analytics
- AI question generation/evaluation & study assistant (when API key configured; smart fallback otherwise)
- PDF upload + text extraction (PyPDF2/pdfplumber) with OCR fallback hook
- Job circular monitoring (manual entry + configurable source fetcher, respects robots/ToS) & application tracker
- Notifications, streaks, performance analytics, Bangla/English UI toggle, dark/light mode

## Deployment (Render + Vercel)
- **Render (backend):** New Web Service → Python; Root Directory `backend`; Build `pip install -r requirements.txt`; Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`; Health Check `/api/health`. Set env vars `AI_PROVIDER=openai`, `AI_API_KEY`, `AI_MODEL=gpt-4o-mini`, `FRONTEND_ORIGIN=https://porasuna-ten.vercel.app`, `DEBUG=false`. `render.yaml` provides the same Blueprint.
- **Vercel (frontend):** New Project → Framework `Vite`; Root Directory `frontend`; Build Command `npm run build`; Output `dist`. `frontend/vercel.json` proxies `/api/*` to `https://porasuna.onrender.com`, so `VITE_API_BASE=/api` needs no change.
- **Database:** SQLite works out of the box but is ephemeral on Render's free plan. For persistent data, create a Render PostgreSQL database and set `DATABASE_URL` to its Internal Database URL (`psycopg2-binary` is included).

## Notes
- Official negative marking is configurable per exam (default off; enable per exam/rule). BB preliminary rule should be confirmed from the relevant recruitment notice.
- Job monitoring only fetches permitted public pages/APIs and never bypasses CAPTCHA/auth. Manual submission is always available.
- Sample data is limited to syllabus/topics and a starter question bank derived from the syllabus; no fabricated job circulars or fake exam results.
