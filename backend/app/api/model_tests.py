from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, Exam, ExamResult, QuestionBank, ExamQuestion
from app.core.security import get_current_user
import random

router = APIRouter()


@router.post("/generate")
def generate_model_tests(count: int = 10, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    # generate 10 full-length 100-mark model tests (or requested count)
    existing = db.query(Exam).filter(Exam.user_id == user.id, Exam.exam_type == "model").count()
    if existing >= count:
        return {"ok": True, "created": 0, "message": f"{existing} model tests already exist."}

    # get bank questions
    bank = db.query(QuestionBank).all()
    if not bank:
        raise HTTPException(status_code=400, detail="Question bank is empty")
    # group by subject
    by_subject = {}
    for q in bank:
        by_subject.setdefault(q.subject_name or "General", []).append(q)

    created = 0
    for n in range(existing + 1, count + 1):
        exam = Exam(user_id=user.id, exam_type="model", title=f"Full-Length Model Test {n}",
                    exam_date=None, scheduled_at=None, duration_minutes=120, total_marks=100,
                    negative_marking=0.0, status="scheduled", model_test_number=n,
                    meta={"description": "100-mark full syllabus model test"})
        db.add(exam)
        db.commit()
        db.refresh(exam)

        # pick 100 marks worth: mix MCQ (1 mark) and written (5 marks)
        selected = []
        # aim ~60 MCQ and ~8 written = 100
        mcqs = [q for q in bank if q.question_type == "mcq"]
        written = [q for q in bank if q.question_type in ("short", "technical", "descriptive")]
        random.shuffle(mcqs)
        random.shuffle(written)
        # avoid repeating across model tests by preferring unused
        used_qids = {q.question_text for q in db.query(ExamQuestion).join(Exam).filter(Exam.user_id == user.id, Exam.exam_type == "model").all()}
        mcqs_pref = [q for q in mcqs if q.question_text not in used_qids] + [q for q in mcqs if q.question_text in used_qids]
        written_pref = [q for q in written if q.question_text not in used_qids] + [q for q in written if q.question_text in used_qids]

        pick_mcq = mcqs_pref[:60]
        pick_written = written_pref[:8]
        # if not enough written, fill with mcq
        while len(pick_mcq) + len(pick_written) * 5 < 100 and len(mcqs_pref) > len(pick_mcq):
            pick_mcq.append(mcqs_pref[len(pick_mcq)])
        # trim/adjust to 100
        total = 0
        final = []
        for q in pick_mcq:
            if total >= 60:
                break
            final.append(("mcq", q, 1.0))
            total += 1
        for q in pick_written:
            if total + 5 > 100:
                continue
            final.append((q.question_type, q, 5.0))
            total += 5
        # fill remainder with mcq
        idx = len(pick_mcq)
        while total < 100 and idx < len(mcqs_pref):
            final.append(("mcq", mcqs_pref[idx], 1.0))
            total += 1
            idx += 1

        random.shuffle(final)
        for i, (qtype, b, marks) in enumerate(final):
            options = list(b.options or [])
            correct = b.correct_answer
            if qtype == "mcq" and options:
                letters = ["A", "B", "C", "D", "E"]
                # resolve correct text
                correct_text = None
                if isinstance(correct, str) and correct.upper() in letters and letters.index(correct.upper()) < len(options):
                    correct_text = options[letters.index(correct.upper())]
                else:
                    for o in options:
                        if str(o).strip().lower() == str(correct).strip().lower():
                            correct_text = o
                            break
                if correct_text is None and options:
                    correct_text = options[0]
                random.shuffle(options)
                correct = "A"
                for oi, o in enumerate(options):
                    if o == correct_text:
                        correct = letters[oi]
                        break
            db.add(ExamQuestion(exam_id=exam.id, topic_id=b.topic_id, subject_name=b.subject_name,
                                question_type=qtype, difficulty=b.difficulty, question_text=b.question_text,
                                options=options, correct_answer=correct, explanation=b.explanation,
                                marks=marks, negative_mark=0.0, order=i))
        exam.total_marks = total
        db.commit()
        created += 1
    return {"ok": True, "created": created}


@router.get("")
def list_model_tests(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exams = db.query(Exam).filter(Exam.user_id == user.id, Exam.exam_type == "model").order_by(Exam.model_test_number).all()
    out = []
    for e in exams:
        r = db.query(ExamResult).filter(ExamResult.exam_id == e.id).first()
        out.append({"id": e.id, "title": e.title, "model_test_number": e.model_test_number, "total_marks": e.total_marks,
                    "duration_minutes": e.duration_minutes, "status": e.status, "obtained_marks": r.obtained_marks if r else None,
                    "accuracy": r.accuracy if r else None})
    return out
