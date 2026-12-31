from datetime import date, datetime
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, UserSetting, TargetExam, UserTargetExam
from app.schemas.schemas import TargetExamSelection
from app.core.security import get_current_user
from app.schemas.schemas import RoadmapOut
from app.services.roadmap_service import selected_exam_ids, common_subjects_and_topics, build_roadmap, generate_smart_plan

router = APIRouter(prefix="/api/target-exams", tags=["target-exams"])


def _today() -> date:
    try:
        return datetime.now(ZoneInfo("Asia/Dhaka")).date()
    except Exception:
        return date.today()


@router.get("")
def list_target_exams(include_inactive: bool = Query(False), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    q = db.query(TargetExam)
    if not include_inactive:
        q = q.filter(TargetExam.is_active == True)
    exams = q.order_by(TargetExam.order, TargetExam.id).all()
    chosen = set(selected_exam_ids(db, user))
    out = []
    for e in exams:
        out.append({
            "id": e.id, "name": e.name, "slug": e.slug, "category": e.category,
            "grade": e.grade, "organization": e.organization, "description": e.description,
            "exam_date": e.exam_date, "source": e.source, "is_active": e.is_active,
            "syllabus_id": e.syllabus_id,
            "syllabus_name": e.syllabus.name if e.syllabus else None,
            "subject_count": len(e.syllabus.subjects) if e.syllabus else 0,
            "topic_count": sum(len(s.topics) for s in e.syllabus.subjects) if e.syllabus else 0,
            "selected": e.id in chosen,
        })
    return out


@router.post("/select")
def select_target_exams(payload: TargetExamSelection, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    ids = sorted(set(int(i) for i in payload.target_exam_ids))
    valid = [e.id for e in db.query(TargetExam).filter(TargetExam.id.in_(ids), TargetExam.is_active == True).all()] if ids else []
    db.query(UserTargetExam).filter(UserTargetExam.user_id == user.id).delete(synchronize_session=False)
    for eid in valid:
        db.add(UserTargetExam(user_id=user.id, target_exam_id=eid))
    setting = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if not setting:
        from app.db.init_db import default_schedule
        setting = UserSetting(user_id=user.id, daily_schedule=default_schedule())
        db.add(setting)
    setting.target_exam_ids = valid
    db.commit()
    return {"ok": True, "target_exam_ids": valid}


@router.get("/overlaps")
def overlaps(exam_ids: str = Query(""), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    ids = [int(x) for x in exam_ids.split(",") if x.strip().isdigit()] if exam_ids else selected_exam_ids(db, user)
    common_subjects, common_topics = common_subjects_and_topics(db, ids)
    return {"common_subjects": common_subjects, "common_topics": common_topics}


@router.get("/roadmap", response_model=RoadmapOut)
def roadmap(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return build_roadmap(db, user)


@router.post("/roadmap/generate")
def generate_roadmap_plan(
    days: int = Query(30, ge=7, le=90),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        days_out = generate_smart_plan(db, user.id, _today(), days, "both", selected_exam_ids(db, user))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"ok": True, "days_generated": len(days_out), "roadmap": build_roadmap(db, user)}
