import json
import re
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, StudyPlanDay, StudySession, UserSetting
from app.schemas.schemas import PlanDayOut, PlanGenerateRequest, SessionUpdate
from app.core.security import get_current_user
from app.services.planner_service import rebalance_missed, compute_day_completion
from app.services.roadmap_service import generate_smart_plan

router = APIRouter()


@router.post("/generate", response_model=list[PlanDayOut])
def generate(payload: PlanGenerateRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    start = payload.start_date or date.today()
    try:
        days = generate_smart_plan(
            db, user.id, start, payload.days, payload.target_exam, payload.target_exam_ids,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return [_day_out(d) for d in days]


@router.get("", response_model=list[PlanDayOut])
def list_plan(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    # auto mark missed
    rebalance_missed(db, user.id)
    days = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id).order_by(StudyPlanDay.day_number).all()
    return [_day_out(d) for d in days]


@router.get("/today", response_model=PlanDayOut | None)
def today_plan(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rebalance_missed(db, user.id)
    d = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.plan_date == date.today()).first()
    if not d:
        # fallback to first pending
        d = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.status == "pending").order_by(StudyPlanDay.day_number).first()
    return _day_out(d) if d else None


@router.put("/sessions/{session_id}")
def update_session(session_id: int, payload: SessionUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    s = db.query(StudySession).filter(StudySession.id == session_id, StudySession.user_id == user.id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(s, k, v)
    db.commit()
    # update day status
    day = s.plan_day
    pct = compute_day_completion(day)
    if pct >= 100:
        day.status = "completed"
    elif any(x.status in ("completed", "in_progress") for x in day.sessions):
        day.status = "in_progress"
    db.commit()
    return {"ok": True, "session_status": s.status, "day_completion_percent": pct}


def _day_topics(d: StudyPlanDay) -> tuple[list[dict], str]:
    raw = d.notes or ""
    try:
        parsed = json.loads(raw)
        items = parsed if isinstance(parsed, list) else (parsed.get("topics", []) if isinstance(parsed, dict) else [])
        if isinstance(items, list):
            return [{"id": t.get("id"), "name": t.get("name", ""), "subject": t.get("subject", ""),
                     "syllabus": t.get("syllabus", ""), "exam_count": t.get("exam_count", 1),
                     "priority": t.get("priority", 2), "estimated_minutes": t.get("estimated_minutes", 45)}
                    for t in items if isinstance(t, dict) and t.get("name")], ""
    except (ValueError, TypeError):
        pass

    topics: list[dict] = []
    seen = set()
    for s in sorted(d.sessions, key=lambda x: x.order):
        if s.session_type not in ("study", "revision") or ": " not in s.title:
            continue
        tail = re.sub(r"\s*\+\d+ more\s*$", "", s.title.split(": ", 1)[1])
        for name in [part.strip() for part in re.split(r";|\|", tail) if part.strip()]:
            if name not in seen:
                seen.add(name)
                topics.append({"id": s.topic_id, "name": name, "subject": "", "syllabus": ""})
    return topics, raw


def _day_out(d: StudyPlanDay) -> dict:
    topics, notes = _day_topics(d)
    meta = {}
    try:
        parsed = json.loads(d.notes or "")
        if isinstance(parsed, dict):
            meta = {"phase": parsed.get("phase", ""), "week": parsed.get("week"),
                    "shared": parsed.get("shared", False), "target_exam_ids": parsed.get("target_exam_ids", [])}
    except (ValueError, TypeError):
        pass
    return {
        "id": d.id, "day_number": d.day_number, "plan_date": d.plan_date, "title": d.title,
        "focus": d.focus, "status": d.status, "notes": notes, "topics": topics, **meta,
        "sessions": [{
            "id": s.id, "plan_day_id": s.plan_day_id, "topic_id": s.topic_id, "title": s.title,
            "session_type": s.session_type, "start_time": s.start_time, "end_time": s.end_time,
            "planned_minutes": s.planned_minutes, "actual_minutes": s.actual_minutes,
            "status": s.status, "notes": s.notes, "order": s.order,
        } for s in sorted(d.sessions, key=lambda x: x.order)],
        "completion_percent": compute_day_completion(d),
    }
