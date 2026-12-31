import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.db.init_db import init_db
from app.tasks.scheduler import start_scheduler, stop_scheduler
from app.api import auth, settings as settings_api, syllabus, planner, exams, analytics, materials, jobs, notifications, assistant, model_tests, calendar, admin, target_exams

app = FastAPI(title=settings.APP_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list(),
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|([a-zA-Z0-9-]+\.)*vercel\.app|([a-zA-Z0-9-]+\.)*onrender\.com)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(settings_api.router, prefix="/api/settings", tags=["settings"])
app.include_router(syllabus.router, prefix="/api/syllabus", tags=["syllabus"])
app.include_router(planner.router, prefix="/api/planner", tags=["planner"])
app.include_router(exams.router, prefix="/api/exams", tags=["exams"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"])
app.include_router(materials.router, prefix="/api/materials", tags=["materials"])
app.include_router(jobs.router, prefix="/api/jobs", tags=["jobs"])
app.include_router(notifications.router, prefix="/api/notifications", tags=["notifications"])
app.include_router(assistant.router, prefix="/api/assistant", tags=["assistant"])
app.include_router(model_tests.router, prefix="/api/model-tests", tags=["model-tests"])
app.include_router(calendar.router, prefix="/api/calendar", tags=["calendar"])
app.include_router(admin.router, tags=["admin"])
app.include_router(target_exams.router, tags=["target-exams"])


@app.on_event("startup")
def on_startup():
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    init_db()
    start_scheduler()


@app.on_event("shutdown")
def on_shutdown():
    stop_scheduler()


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.APP_NAME}
