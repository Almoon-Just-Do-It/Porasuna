from datetime import date, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, StudyPlanDay, Exam, JobApplication
from app.core.security import get_current_user

router = APIRouter()


@router.get("")
def get_calendar(month: int = None, year: int = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    today = date.today()
    month = month or today.month
    year = year or today.year
    start = date(year, month, 1)
    # end of month
    if month == 12:
        end = date(year + 1, 1, 1) - timedelta(days=1)
    else:
        end = date(year, month + 1, 1) - timedelta(days=1)

    events = []
    # study plan days
    days = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.plan_date >= start, StudyPlanDay.plan_date <= end).all()
    for d in days:
        events.append({"date": d.plan_date.isoformat(), "type": "study", "title": d.title, "status": d.status, "ref_id": d.id})
    # exams
    exams = db.query(Exam).filter(Exam.user_id == user.id, Exam.exam_date >= start, Exam.exam_date <= end).all()
    for e in exams:
        events.append({"date": e.exam_date.isoformat(), "type": "exam", "title": e.title, "status": e.status, "ref_id": e.id})
    # job deadlines
    apps = db.query(JobApplication).filter(JobApplication.user_id == user.id).all()
    for a in apps:
        if a.deadline and start <= a.deadline <= end:
            events.append({"date": a.deadline.isoformat(), "type": "deadline", "title": f"Deadline: {a.position}", "status": a.status, "ref_id": a.id})
        if a.exam_date and start <= a.exam_date <= end:
            events.append({"date": a.exam_date.isoformat(), "type": "job_exam", "title": f"Job Exam: {a.position}", "status": a.status, "ref_id": a.id})

    return {"month": month, "year": year, "events": events}
