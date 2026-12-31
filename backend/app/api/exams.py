from datetime import date, datetime
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, Exam, ExamResult, ExamQuestion, ExamAnswer, StudyPlanDay
from app.schemas.schemas import ExamOut, ExamListOut, ExamSubmitRequest, ExamResultOut, ExamReviewOut, QuestionReviewOut
from app.core.security import get_current_user
from app.services.exam_service import generate_daily_exam, start_exam, submit_exam

router = APIRouter()


def _today() -> date:
    try:
        return datetime.now(ZoneInfo("Asia/Dhaka")).date()
    except Exception:
        return date.today()


@router.get("", response_model=list[ExamListOut])
def list_exams(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exams = db.query(Exam).filter(Exam.user_id == user.id).order_by(Exam.id.desc()).all()
    out = []
    for e in exams:
        res = db.query(ExamResult).filter(ExamResult.exam_id == e.id).first()
        out.append({
            "id": e.id, "exam_type": e.exam_type, "title": e.title, "exam_date": e.exam_date,
            "scheduled_at": e.scheduled_at, "duration_minutes": e.duration_minutes,
            "total_marks": e.total_marks, "status": e.status, "model_test_number": e.model_test_number,
            "obtained_marks": res.obtained_marks if res else None,
        })
    return out


@router.post("/daily/generate")
def generate_daily(for_date: date = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    d = for_date or _today()
    plan_day = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user.id, StudyPlanDay.plan_date == d).first()
    exam, created = generate_daily_exam(db, user.id, d, plan_day)
    meta = exam.meta or {}
    return {"ok": True, "created": created, "exam_id": exam.id, "status": exam.status, "ai_questions": meta.get("ai_questions", 0), "bank_questions": meta.get("bank_questions", 0)}


@router.get("/daily/today")
def get_today_exam(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.user_id == user.id, Exam.exam_type == "daily", Exam.exam_date == _today()).first()
    if not exam:
        return {"exists": False}
    return {"exists": True, "exam_id": exam.id, "status": exam.status, "title": exam.title, "duration_minutes": exam.duration_minutes, "total_marks": exam.total_marks}


@router.get("/{exam_id}")
def get_exam(exam_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.user_id == user.id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    # do not expose correct answers before submit
    qs = []
    for q in sorted(exam.questions, key=lambda x: x.order):
        qs.append({
            "id": q.id, "exam_id": q.exam_id, "topic_id": q.topic_id, "subject_name": q.subject_name,
            "question_type": q.question_type, "difficulty": q.difficulty, "question_text": q.question_text,
            "options": q.options or [], "marks": q.marks, "negative_mark": q.negative_mark, "order": q.order,
        })
    return {
        "id": exam.id, "exam_type": exam.exam_type, "title": exam.title, "exam_date": exam.exam_date,
        "scheduled_at": exam.scheduled_at, "duration_minutes": exam.duration_minutes, "total_marks": exam.total_marks,
        "negative_marking": exam.negative_marking, "status": exam.status, "started_at": exam.started_at,
        "submitted_at": exam.submitted_at, "plan_day_id": exam.plan_day_id, "model_test_number": exam.model_test_number,
        "questions": qs,
    }


@router.post("/{exam_id}/start")
def start(exam_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.user_id == user.id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    start_exam(db, exam)
    return {"ok": True, "status": exam.status, "started_at": exam.started_at}


@router.post("/{exam_id}/save")
def save_progress(exam_id: int, payload: ExamSubmitRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.user_id == user.id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if exam.status == "submitted":
        return {"ok": True, "status": "submitted"}
    from app.models.models import ExamAnswer
    from datetime import datetime
    for a in payload.answers:
        ea = db.query(ExamAnswer).filter(ExamAnswer.question_id == a.question_id).first()
        if not ea:
            ea = ExamAnswer(question_id=a.question_id, exam_id=exam.id, user_id=user.id)
            db.add(ea)
        ea.answer_text = a.answer_text or ""
        ea.selected_option = a.selected_option or ""
        ea.answered_at = datetime.utcnow()
    db.commit()
    return {"ok": True}


@router.get("/{exam_id}/saved")
def get_saved(exam_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.user_id == user.id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    from app.models.models import ExamAnswer
    ans = db.query(ExamAnswer).filter(ExamAnswer.exam_id == exam.id, ExamAnswer.user_id == user.id).all()
    return [{"question_id": a.question_id, "answer_text": a.answer_text, "selected_option": a.selected_option} for a in ans]


@router.post("/{exam_id}/submit", response_model=ExamResultOut)
def submit(exam_id: int, payload: ExamSubmitRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.user_id == user.id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    result = submit_exam(db, user.id, exam, payload.answers)
    return result


@router.get("/{exam_id}/review", response_model=ExamReviewOut)
def review(exam_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.user_id == user.id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    result = db.query(ExamResult).filter(ExamResult.exam_id == exam.id).first()
    questions = []
    for q in sorted(exam.questions, key=lambda x: x.order):
        a = db.query(ExamAnswer).filter(ExamAnswer.question_id == q.id).first()
        questions.append({
            "id": q.id, "exam_id": q.exam_id, "topic_id": q.topic_id, "subject_name": q.subject_name,
            "question_type": q.question_type, "difficulty": q.difficulty, "question_text": q.question_text,
            "options": q.options or [], "marks": q.marks, "negative_mark": q.negative_mark, "order": q.order,
            "correct_answer": q.correct_answer, "explanation": q.explanation,
            "user_answer": a.answer_text if a else None,
            "selected_option": a.selected_option if a else None,
            "is_correct": a.is_correct if a else None,
            "marks_awarded": a.marks_awarded if a else 0,
            "ai_feedback": a.ai_feedback if a else "",
        })
    return {
        "exam": {"id": exam.id, "exam_type": exam.exam_type, "title": exam.title, "exam_date": exam.exam_date,
                 "scheduled_at": exam.scheduled_at, "duration_minutes": exam.duration_minutes,
                 "total_marks": exam.total_marks, "status": exam.status, "model_test_number": exam.model_test_number,
                 "obtained_marks": result.obtained_marks if result else None},
        "result": result,
        "questions": questions,
    }
