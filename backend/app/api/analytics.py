from datetime import date, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.db.session import get_db
from app.models.models import User, Exam, ExamResult, StudyPlanDay, StudySession, TopicProgress, Topic, Subject, Syllabus, JobCircular, JobApplication
from app.core.security import get_current_user
from app.services.ai_service import generate_recommendations_from_results
from app.services.planner_service import compute_day_completion
from app.services.roadmap_service import build_roadmap, selected_exam_ids

router = APIRouter()


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    today = date.today()
    plan_today = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.plan_date == today).first()
    if not plan_today:
        plan_today = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.status == "pending").order_by(StudyPlanDay.day_number).first()

    # progress
    total_topics = db.query(Topic).count()
    completed_topics = db.query(TopicProgress).filter(TopicProgress.user_id == user.id, TopicProgress.status == "completed").count()
    overall_pct = round(completed_topics * 100 / total_topics, 1) if total_topics else 0

    def syllabus_pct(slug):
        tids = [t.id for t in db.query(Topic).join(Subject).join(Syllabus).filter(Syllabus.slug == slug).all()]
        if not tids:
            return 0
        done = db.query(TopicProgress).filter(TopicProgress.user_id == user.id, TopicProgress.topic_id.in_(tids), TopicProgress.status == "completed").count()
        return round(done * 100 / len(tids), 1)

    # exams
    results = db.query(ExamResult).filter(ExamResult.user_id == user.id).order_by(ExamResult.created_at.desc()).all()
    avg_marks = round(sum(r.obtained_marks for r in results) / len(results), 1) if results else 0
    avg_accuracy = round(sum(r.accuracy for r in results) / len(results), 1) if results else 0
    today_exam = db.query(Exam).filter(Exam.user_id == user.id, Exam.exam_date == today, Exam.exam_type == "daily").first()

    # streak (consecutive days with any completed study session up to today)
    streak = 0
    d = today
    for _ in range(60):
        day = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.plan_date == d).first()
        if day and any(s.status == "completed" for s in day.sessions):
            streak += 1
            d = d - timedelta(days=1)
        else:
            # allow if today not done yet, check yesterday
            if d == today:
                d = d - timedelta(days=1)
                continue
            break

    # jobs
    total_jobs = db.query(JobCircular).count()
    apps = db.query(JobApplication).filter(JobApplication.user_id == user.id).all()
    upcoming_deadlines = []
    for a in apps:
        if a.deadline and a.deadline >= today:
            upcoming_deadlines.append({"type": "application", "title": f"{a.position} - {a.organization}", "date": a.deadline.isoformat(), "status": a.status})
    upcoming_deadlines = sorted(upcoming_deadlines, key=lambda x: x["date"])[:5]

    recent_results = []
    for r in results[:5]:
        ex = db.query(Exam).filter(Exam.id == r.exam_id).first()
        recent_results.append({"exam_id": r.exam_id, "title": ex.title if ex else "Exam", "obtained": r.obtained_marks, "total": r.total_marks, "accuracy": r.accuracy, "date": r.created_at.isoformat()})

    recs = generate_recommendations_from_results(results)
    roadmap = build_roadmap(db, user, selected_exam_ids(db, user))

    # today's sessions
    today_sessions = []
    today_pct = 0
    if plan_today:
        today_pct = compute_day_completion(plan_today)
        for s in sorted(plan_today.sessions, key=lambda x: x.order):
            today_sessions.append({"id": s.id, "title": s.title, "type": s.session_type, "start": s.start_time, "end": s.end_time, "status": s.status})

    return {
        "today": {
            "date": today.isoformat(),
            "day_number": plan_today.day_number if plan_today else None,
            "title": plan_today.title if plan_today else "No plan yet",
            "focus": plan_today.focus if plan_today else "",
            "completion_percent": today_pct,
            "sessions": today_sessions,
        },
        "progress": {
            "overall_percent": overall_pct,
            "completed_topics": completed_topics,
            "total_topics": total_topics,
            "bangladesh_bank_percent": syllabus_pct("bangladesh-bank-ict"),
            "bcs_percent": syllabus_pct("bcs-50th-preliminary"),
            "selected_exams": roadmap["syllabus_progress"],
        },
        "exam": {
            "today_exam_id": today_exam.id if today_exam else None,
            "today_exam_status": today_exam.status if today_exam else "not_generated",
            "total_attempted": len(results),
            "average_marks": avg_marks,
            "average_accuracy": avg_accuracy,
        },
        "jobs": {
            "total_circulars": total_jobs,
            "total_applications": len(apps),
            "applied": len([a for a in apps if a.status in ("Applied", "Application Submitted")]),
        },
        "streak": {"current": streak},
        "recommendations": recs,
        "upcoming_deadlines": upcoming_deadlines,
        "recent_results": recent_results,
        "roadmap": roadmap,
    }


@router.get("/performance")
def performance(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    results = db.query(ExamResult).filter(ExamResult.user_id == user.id).order_by(ExamResult.created_at.asc()).all()
    trend = []
    for r in results:
        ex = db.query(Exam).filter(Exam.id == r.exam_id).first()
        trend.append({
            "exam_id": r.exam_id, "title": ex.title if ex else "Exam", "type": ex.exam_type if ex else "",
            "date": r.created_at.date().isoformat(), "obtained": r.obtained_marks, "total": r.total_marks,
            "accuracy": r.accuracy, "correct": r.correct_count, "incorrect": r.incorrect_count,
            "unanswered": r.unanswered_count,
        })

    # subject aggregation
    subj_agg = {}
    for r in results:
        for name, s in (r.subject_breakdown or {}).items():
            subj_agg.setdefault(name, {"subject": name, "obtained": 0, "total": 0, "correct": 0, "incorrect": 0})
            subj_agg[name]["obtained"] += s.get("obtained", 0)
            subj_agg[name]["total"] += s.get("total", 0)
            subj_agg[name]["correct"] += s.get("correct", 0)
            subj_agg[name]["incorrect"] += s.get("incorrect", 0)
    subject_performance = []
    for name, s in subj_agg.items():
        pct = round(s["obtained"] * 100 / s["total"], 1) if s["total"] else 0
        subject_performance.append({**s, "percent": pct})
    subject_performance.sort(key=lambda x: x["percent"])

    # weak topics frequency
    weak_freq = {}
    for r in results:
        for w in (r.weak_topics or []):
            name = w.get("name") or w.get("subject") or "Unknown"
            weak_freq[name] = weak_freq.get(name, 0) + w.get("wrong", 1)
    weak_topics = sorted([{"name": k, "wrong": v} for k, v in weak_freq.items()], key=lambda x: x["wrong"], reverse=True)[:10]

    return {"trend": trend, "subject_performance": subject_performance, "weak_topics": weak_topics}
