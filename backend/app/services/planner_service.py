import json
from datetime import date, timedelta, datetime
from sqlalchemy.orm import Session
from app.models.models import StudyPlanDay, StudySession, Topic, Subject, Syllabus, UserSetting, TopicProgress, Exam
from app.db.init_db import default_schedule


def _get_setting(db: Session, user_id: int) -> UserSetting:
    s = db.query(UserSetting).filter(UserSetting.user_id == user_id).first()
    if not s:
        s = UserSetting(user_id=user_id, daily_schedule=default_schedule())
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


def _target_topics(db: Session, target_exam: str):
    q = db.query(Topic).join(Subject).join(Syllabus)
    if target_exam == "bangladesh_bank":
        q = q.filter(Syllabus.slug == "bangladesh-bank-ict")
    elif target_exam == "bcs":
        q = q.filter(Syllabus.slug == "bcs-50th-preliminary")
    else:
        q = q.filter(Syllabus.slug.in_(["bangladesh-bank-ict", "bcs-50th-preliminary", "cloud-it-solution"]))
    # order: high priority first, then by syllabus/subject order
    return q.order_by(Topic.priority.asc(), Subject.syllabus_id.asc(), Subject.order.asc(), Topic.order.asc()).all()


def generate_plan(db: Session, user_id: int, start: date, days: int = 30, target_exam: str = "both"):
    # clear existing plan for user (keep exams history)
    old_days = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user_id).all()
    for d in old_days:
        db.delete(d)
    db.commit()

    topics = _target_topics(db, target_exam)
    # distribute topics across first 20 days; last 10 are model tests
    study_days = min(20, days)
    model_days = max(0, days - study_days)
    # chunk topics
    chunks = [[] for _ in range(study_days)]
    for i, t in enumerate(topics):
        chunks[i % study_days].append(t)

    schedule = default_schedule()
    study_blocks = [b for b in schedule if b["type"] in ("study", "revision")]
    # we use two main study blocks + late revision block
    main_blocks = [b for b in schedule if b["label"] in ("Main Study Session 1", "Main Study Session 2", "BCS / General Knowledge / Revision")]

    for i in range(days):
        day_num = i + 1
        plan_date = start + timedelta(days=i)
        if i < study_days:
            day_topics = chunks[i]
            focus = "Syllabus Study"
            if day_topics:
                first = day_topics[0]
                focus = first.subject.syllabus.name if first.subject and first.subject.syllabus else "Study"
            topic_records = [{
                "id": t.id,
                "name": t.name,
                "subject": t.subject.name if t.subject else "",
                "syllabus": t.subject.syllabus.name if t.subject and t.subject.syllabus else "",
            } for t in day_topics]
            pd = StudyPlanDay(user_id=user_id, day_number=day_num, plan_date=plan_date,
                              title=f"Day {day_num}: Core Study", focus=focus, status="pending",
                              notes=json.dumps(topic_records))
            db.add(pd)
            db.commit()
            db.refresh(pd)
            # create sessions from main blocks mapped to topics
            order = 0
            # split topics across 3 blocks
            for bi, block in enumerate(main_blocks):
                block_topics = [t for idx, t in enumerate(day_topics) if idx % len(main_blocks) == bi]
                title = block["label"]
                if block_topics:
                    names = "; ".join(t.name for t in block_topics)
                    title = f"{block['label']}: {names}"[:255]
                sess = StudySession(plan_day_id=pd.id, user_id=user_id,
                                    topic_id=block_topics[0].id if block_topics else None,
                                    title=title, session_type="study" if "Study" in block["label"] else "revision",
                                    start_time=block["start"], end_time=block["end"],
                                    planned_minutes=_minutes_between(block["start"], block["end"]),
                                    status="pending", order=order)
                db.add(sess)
                order += 1
            # add fixed exam/review sessions
            fixed = [
                ("Exam preparation", "revision", "20:45", "21:00"),
                ("AI-Powered Daily Examination", "exam", "21:00", "22:00"),
                ("Result review and mistake analysis", "review", "22:00", "22:30"),
                ("Quick revision and next-day planning", "revision", "23:30", "00:00"),
            ]
            for label, stype, st, et in fixed:
                db.add(StudySession(plan_day_id=pd.id, user_id=user_id, title=label, session_type=stype,
                                    start_time=st, end_time=et, planned_minutes=_minutes_between(st, et),
                                    status="pending", order=order))
                order += 1
            db.commit()
        else:
            model_num = i - study_days + 1
            pd = StudyPlanDay(user_id=user_id, day_number=day_num, plan_date=plan_date,
                              title=f"Day {day_num}: Full Model Test {model_num}", focus="Model Test & Revision",
                              status="pending", notes="[]")
            db.add(pd)
            db.commit()
            db.refresh(pd)
            order = 0
            blocks = [
                ("Revision - Weak Topics", "revision", "17:45", "19:15", None),
                ("Light Review / Formula & Notes", "revision", "19:45", "20:45", None),
                (f"Full-Length Model Test {model_num} (100 marks)", "exam", "21:00", "22:00", None),
                ("Model Test Review & Mistake Analysis", "review", "22:00", "23:00", None),
                ("Next-day planning", "revision", "23:30", "00:00", None),
            ]
            for label, stype, st, et, tid in blocks:
                db.add(StudySession(plan_day_id=pd.id, user_id=user_id, topic_id=tid, title=label,
                                    session_type=stype, start_time=st, end_time=et,
                                    planned_minutes=_minutes_between(st, et), status="pending", order=order))
                order += 1
            db.commit()
    return db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user_id).order_by(StudyPlanDay.day_number).all()


def _minutes_between(start: str, end: str) -> int:
    try:
        sh, sm = map(int, start.split(":"))
        eh, em = map(int, end.split(":"))
        s = sh * 60 + sm
        e = eh * 60 + em
        if e <= s:
            e += 24 * 60
        return e - s
    except Exception:
        return 60


def rebalance_missed(db: Session, user_id: int):
    """If past days are missed/incomplete, mark them missed and shift pending topics by extending notes.
    Simple approach: mark overdue pending days as missed and keep future schedule; future generator can be re-run.
    """
    today = date.today()
    days = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user_id, StudyPlanDay.plan_date < today, StudyPlanDay.status == "pending").all()
    for d in days:
        d.status = "missed"
        for s in d.sessions:
            if s.status == "pending":
                s.status = "missed"
    db.commit()
    return len(days)


def compute_day_completion(day: StudyPlanDay) -> float:
    sessions = [s for s in day.sessions if s.session_type in ("study", "revision", "exam", "review")]
    if not sessions:
        return 0.0
    done = sum(1 for s in sessions if s.status == "completed")
    return round(done * 100.0 / len(sessions), 1)
