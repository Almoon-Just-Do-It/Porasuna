import random
from datetime import datetime, date, timedelta
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.models import (
    Exam, ExamQuestion, ExamAnswer, ExamResult, QuestionBank, Topic, Subject, Syllabus,
    StudyPlanDay, StudySession, TopicProgress, Notification
)
from app.services.ai_service import generate_exam_questions_sync


def _pick_questions(db: Session, user_id: int, topic_ids: list, exam_category: str, total: int = 20):
    """Pick questions from bank preferring given topics, mix difficulties."""
    # gather bank questions
    q = db.query(QuestionBank)
    if exam_category in ("bangladesh_bank", "bcs"):
        q = q.filter(QuestionBank.exam_category.in_([exam_category, "general"]))
    pool = q.all()
    if not pool:
        pool = db.query(QuestionBank).all()
    if not pool:
        return []

    # score by topic match and difficulty mix
    matched = [x for x in pool if x.topic_id in topic_ids] if topic_ids else []
    others = [x for x in pool if x not in matched]
    random.shuffle(matched)
    random.shuffle(others)
    selected = (matched + others)[:total]
    # ensure difficulty mix
    return selected


def generate_daily_exam(db: Session, user_id: int, for_date: date = None, plan_day: StudyPlanDay = None):
    for_date = for_date or date.today()
    # prevent duplicate
    existing = db.query(Exam).filter(Exam.user_id == user_id, Exam.exam_type == "daily", Exam.exam_date == for_date).first()
    if existing:
        return existing, False

    if not plan_day:
        plan_day = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user_id, StudyPlanDay.plan_date == for_date).first()
    # determine topics from plan day
    topic_ids = []
    topic_names = []
    focus = "General"
    exam_category = "general"
    if plan_day:
        for s in plan_day.sessions:
            if s.topic_id:
                topic_ids.append(s.topic_id)
                if s.topic and s.topic.name:
                    topic_names.append(s.topic.name)
        focus = plan_day.focus or focus
        if "Bangladesh Bank" in focus:
            exam_category = "bangladesh_bank"
        elif "BCS" in focus:
            exam_category = "bcs"
        else:
            exam_category = "general"
    else:
        # fallback: use recent ongoing topics
        tps = db.query(TopicProgress).filter(TopicProgress.user_id == user_id, TopicProgress.status.in_(["ongoing", "revision_required"])).limit(10).all()
        topic_ids = [tp.topic_id for tp in tps]
        for tp in tps:
            t = db.query(Topic).filter(Topic.id == tp.topic_id).first()
            if t:
                topic_names.append(t.name)

    bank = _pick_questions(db, user_id, topic_ids, exam_category, total=20)
    # fallback: generate basic questions from topic names if bank too small
    if len(bank) < 10:
        bank = _pick_questions(db, user_id, [], exam_category, total=20)

    title = f"Daily Exam - {for_date.isoformat()}"
    exam = Exam(user_id=user_id, exam_type="daily", title=title, exam_date=for_date,
                scheduled_at=datetime.combine(for_date, datetime.strptime("21:00", "%H:%M").time()),
                duration_minutes=60, total_marks=0, negative_marking=0.0, status="scheduled",
                plan_day_id=plan_day.id if plan_day else None,
                meta={"focus": focus, "category": exam_category})
    db.add(exam)
    db.commit()
    db.refresh(exam)

    total_marks = 0
    ai_questions = generate_exam_questions_sync(db, user_id, topic_names, exam_category, total=12)
    used = 0
    if ai_questions:
        for i, q in enumerate(ai_questions[:12]):
            qtype = q.get("question_type", "mcq")
            marks = float(q.get("marks", 1 if qtype == "mcq" else 5))
            options = list(q.get("options") or [])
            correct = q.get("correct_answer", "A")
            if qtype == "mcq" and options:
                letters = ["A", "B", "C", "D", "E"]
                # AI provides letter; keep as-is but ensure valid
                if str(correct).upper() not in letters[:len(options)]:
                    correct = "A"
                else:
                    correct = str(correct).upper()
            eq = ExamQuestion(exam_id=exam.id, topic_id=topic_ids[0] if topic_ids else None, subject_name=q.get("subject_name", "General"),
                              question_type=qtype, difficulty=q.get("difficulty", "medium"),
                              question_text=q.get("question_text", ""), options=options,
                              correct_answer=str(correct), explanation=q.get("explanation", ""),
                              marks=marks, negative_mark=0.0, order=i)
            db.add(eq)
            total_marks += marks
            used += 1

    for i, b in enumerate(bank, start=used):
        marks = 1.0 if b.question_type == "mcq" else (5.0 if b.question_type in ("short", "technical") else 5.0)
        # randomize options
        options = list(b.options or [])
        correct = b.correct_answer
        if b.question_type == "mcq" and options:
            # options are stored as list of texts; correct is letter or text
            # normalize: keep as texts and shuffle, store correct as letter A-D
            correct_text = _resolve_correct_text(options, correct)
            random.shuffle(options)
            letters = ["A", "B", "C", "D", "E"]
            correct_letter = "A"
            for idx, opt in enumerate(options):
                if opt == correct_text:
                    correct_letter = letters[idx]
                    break
            correct = correct_letter
        eq = ExamQuestion(exam_id=exam.id, topic_id=b.topic_id, subject_name=b.subject_name,
                          question_type=b.question_type, difficulty=b.difficulty,
                          question_text=b.question_text, options=options,
                          correct_answer=correct, explanation=b.explanation,
                          marks=marks, negative_mark=0.0, order=i)
        db.add(eq)
        total_marks += marks
    exam.total_marks = total_marks
    exam.meta = {**(exam.meta or {}), "focus": focus, "category": exam_category, "ai_questions": used, "bank_questions": len(bank)}
    db.commit()
    db.refresh(exam)
    return exam, True


def _resolve_correct_text(options, correct):
    letters = ["A", "B", "C", "D", "E"]
    if isinstance(correct, str) and correct.upper() in letters:
        idx = letters.index(correct.upper())
        if idx < len(options):
            return options[idx]
    # maybe correct is the text itself
    for o in options:
        if str(o).strip().lower() == str(correct).strip().lower():
            return o
    return options[0] if options else correct


def start_exam(db: Session, exam: Exam):
    if exam.status == "scheduled":
        exam.status = "in_progress"
        exam.started_at = datetime.utcnow()
        db.commit()
        db.refresh(exam)
    return exam


def submit_exam(db: Session, user_id: int, exam: Exam, answers: list):
    if exam.status == "submitted":
        return exam.result
    # save answers
    ans_map = {a.question_id: a for a in answers}
    total = 0.0
    obtained = 0.0
    correct = 0
    incorrect = 0
    unanswered = 0
    subject_stats = {}
    weak_topics = {}

    for q in exam.questions:
        total += q.marks
        a = ans_map.get(q.id)
        answer_text = a.answer_text if a else ""
        selected_option = a.selected_option if a else ""
        is_correct = None
        marks_awarded = 0.0
        feedback = ""

        if q.question_type == "mcq":
            if selected_option:
                is_correct = selected_option.strip().upper() == q.correct_answer.strip().upper()
                if is_correct:
                    marks_awarded = q.marks
                    correct += 1
                else:
                    marks_awarded = - (exam.negative_marking or q.negative_mark or 0)
                    incorrect += 1
                    feedback = f"Correct answer is {q.correct_answer}. {q.explanation}"
            else:
                unanswered += 1
                is_correct = False
                feedback = f"Not answered. Correct answer is {q.correct_answer}. {q.explanation}"
        else:
            # descriptive/short/technical: simple keyword-based evaluation (AI hook can replace)
            if answer_text.strip():
                marks_awarded, is_correct, feedback = _evaluate_text_answer(q, answer_text)
                if is_correct:
                    correct += 1
                else:
                    incorrect += 1
            else:
                unanswered += 1
                is_correct = False
                marks_awarded = 0
                feedback = f"Not answered. Model answer: {q.correct_answer}"

        obtained += marks_awarded
        # upsert answer
        ea = db.query(ExamAnswer).filter(ExamAnswer.question_id == q.id).first()
        if not ea:
            ea = ExamAnswer(question_id=q.id, exam_id=exam.id, user_id=user_id)
            db.add(ea)
        ea.answer_text = answer_text
        ea.selected_option = selected_option
        ea.is_correct = is_correct
        ea.marks_awarded = marks_awarded
        ea.ai_feedback = feedback
        ea.answered_at = datetime.utcnow()

        # subject stats
        subj = q.subject_name or "General"
        subject_stats.setdefault(subj, {"total": 0, "obtained": 0, "correct": 0, "incorrect": 0, "unanswered": 0})
        subject_stats[subj]["total"] += q.marks
        subject_stats[subj]["obtained"] += marks_awarded
        if is_correct is True:
            subject_stats[subj]["correct"] += 1
        elif is_correct is False and (selected_option or answer_text.strip()):
            subject_stats[subj]["incorrect"] += 1
        else:
            subject_stats[subj]["unanswered"] += 1

        # weak topics
        if is_correct is False:
            key = str(q.topic_id or q.subject_name)
            weak_topics[key] = weak_topics.get(key, {"topic_id": q.topic_id, "subject": subj, "name": subj, "wrong": 0})
            weak_topics[key]["wrong"] += 1

    obtained = max(0.0, round(obtained, 2))
    accuracy = round((correct / len(exam.questions) * 100), 1) if exam.questions else 0
    time_taken = 0
    if exam.started_at:
        time_taken = int((datetime.utcnow() - exam.started_at).total_seconds())

    weak_list = sorted(weak_topics.values(), key=lambda x: x["wrong"], reverse=True)[:10]
    # enrich weak topic names
    for w in weak_list:
        if w.get("topic_id"):
            t = db.query(Topic).filter(Topic.id == w["topic_id"]).first()
            if t:
                w["name"] = t.name
                # mark topic as revision required
                tp = db.query(TopicProgress).filter(TopicProgress.user_id == user_id, TopicProgress.topic_id == t.id).first()
                if not tp:
                    tp = TopicProgress(user_id=user_id, topic_id=t.id, status="revision_required", completion_percent=50)
                    db.add(tp)
                elif tp.status == "completed":
                    tp.status = "revision_required"
                    tp.completion_percent = min(tp.completion_percent, 80)

    recommendations = _build_recommendations(subject_stats, weak_list, accuracy)

    exam.status = "submitted"
    exam.submitted_at = datetime.utcnow()
    result = db.query(ExamResult).filter(ExamResult.exam_id == exam.id).first()
    if not result:
        result = ExamResult(exam_id=exam.id, user_id=user_id)
        db.add(result)
    result.total_marks = total
    result.obtained_marks = obtained
    result.correct_count = correct
    result.incorrect_count = incorrect
    result.unanswered_count = unanswered
    result.accuracy = accuracy
    result.time_taken_seconds = time_taken
    result.subject_breakdown = subject_stats
    result.weak_topics = weak_list
    result.recommendations = recommendations
    result.created_at = datetime.utcnow()

    db.commit()
    db.refresh(result)

    # notification
    db.add(Notification(user_id=user_id, title="Exam evaluated",
                        message=f"{exam.title}: {obtained}/{total} ({accuracy}% accuracy).",
                        type="exam", link=f"/exams/{exam.id}/review"))
    db.commit()
    return result


def _evaluate_text_answer(question, answer_text: str):
    """Simple transparent rubric-based evaluator (fallback when no AI)."""
    model = (question.correct_answer or "").lower()
    ans = answer_text.lower()
    if not model:
        # no model answer: give partial credit for effort
        words = len(answer_text.split())
        if words > 30:
            return question.marks * 0.7, True, "Answer recorded. No model answer configured; awarded partial credit based on response length. Add a model answer for stricter grading."
        elif words > 10:
            return question.marks * 0.4, False, "Answer is brief. Provide more key points for full marks."
        return 0.0, False, "Answer too short."
    # keyword overlap
    keywords = [w.strip(".,()[]") for w in model.split() if len(w) > 4]
    keywords = list(dict.fromkeys(keywords))[:12]
    hits = sum(1 for k in keywords if k in ans)
    ratio = hits / max(1, len(keywords))
    if ratio >= 0.6:
        marks = round(question.marks * min(1.0, 0.7 + ratio * 0.3), 2)
        return marks, True, f"Good answer. Covered key points ({hits}/{len(keywords)})."
    elif ratio >= 0.3:
        marks = round(question.marks * 0.5, 2)
        return marks, False, f"Partial answer ({hits}/{len(keywords)} key points). Model answer: {question.correct_answer}"
    else:
        return 0.0, False, f"Answer misses key points. Model answer: {question.correct_answer}"


def _build_recommendations(subject_stats: dict, weak_list: list, accuracy: float):
    lines = []
    if accuracy >= 80:
        lines.append("Strong overall performance. Keep consistency and focus on speed/accuracy.")
    elif accuracy >= 60:
        lines.append("Decent performance, but there is room to improve weak areas.")
    else:
        lines.append("Performance needs improvement. Prioritize revision of weak topics before new material.")
    # weak subjects
    weak_subs = [(name, s) for name, s in subject_stats.items() if s["total"] > 0 and (s["obtained"] / s["total"]) < 0.6]
    weak_subs.sort(key=lambda x: x[1]["obtained"] / max(1, x[1]["total"]))
    if weak_subs:
        names = ", ".join([n for n, _ in weak_subs[:3]])
        lines.append(f"Weak subjects to revise: {names}.")
    strong = [(name, s) for name, s in subject_stats.items() if s["total"] > 0 and (s["obtained"] / s["total"]) >= 0.8]
    if strong:
        names = ", ".join([n for n, _ in strong[:2]])
        lines.append(f"Strong areas: {names}.")
    if weak_list:
        top = ", ".join([w.get("name", "Topic") for w in weak_list[:3]])
        lines.append(f"Revise these topics next: {top}.")
    return " ".join(lines)
