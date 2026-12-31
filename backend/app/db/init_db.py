import re
from sqlalchemy import inspect, text
from app.db.session import SessionLocal, engine, Base
from app.models.models import User, UserSetting, Syllabus, Subject, Topic, QuestionBank, TargetExam, UserTargetExam
from app.core.security import hash_password
from app.data.seed_data import SYLLABUS_SEED, QUESTION_SEED
from app.data.exams_seed import TARGET_EXAM_SEED


DEFAULT_TARGET_SLUGS = [
    "bangladesh-bank-ad-ict",
    "bcs-52nd-preliminary",
    "bank-senior-officer",
]


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:110] or "exam"


def _seed_syllabus(db, s: dict) -> Syllabus:
    existing = db.query(Syllabus).filter(Syllabus.slug == s["slug"]).first()
    if existing:
        return existing
    syl = Syllabus(name=s["name"], slug=s["slug"], description=s.get("description", ""), source=s.get("source", ""))
    db.add(syl)
    db.commit()
    db.refresh(syl)
    for si, subj in enumerate(s.get("subjects", [])):
        subject = Subject(syllabus_id=syl.id, name=subj["name"], marks=subj.get("marks", 0),
                          category=subj.get("category", ""), order=subj.get("order", si))
        db.add(subject)
        db.commit()
        db.refresh(subject)
        for ti, t in enumerate(subj.get("topics", [])):
            if isinstance(t, str):
                t = {"name": t}
            db.add(Topic(
                subject_id=subject.id,
                name=t["name"],
                description=t.get("description", ""),
                reference=t.get("reference", ""),
                estimated_minutes=t.get("estimated_minutes", 60),
                priority=t.get("priority", 2),
                order=ti,
            ))
        db.commit()
    return syl


def _migrate_columns():
    insp = inspect(engine)
    is_pg = engine.dialect.name == "postgresql"
    changes = [
        ("users", "role", "VARCHAR(20)", "UPDATE users SET role = 'student' WHERE role IS NULL"),
        ("user_settings", "target_exam_ids", "JSONB" if is_pg else "JSON",
         "UPDATE user_settings SET target_exam_ids = '[]'::jsonb" if is_pg else "UPDATE user_settings SET target_exam_ids = '[]'"),
    ]
    with engine.begin() as conn:
        for table, col, coltype, backfill in changes:
            columns = {c["name"] for c in insp.get_columns(table)} if insp.has_table(table) else set()
            if columns and col not in columns:
                conn.execute(text(f'ALTER TABLE {table} ADD COLUMN {col} {coltype}'))
                conn.execute(text(backfill))


def init_db():
    _migrate_columns()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # default admin user
        admin = db.query(User).filter(User.email == "admin@local.app").first()
        if not admin:
            admin = User(
                email="admin@local.app",
                name="Admin",
                role="admin",
                hashed_password=hash_password("admin123"),
                language="en",
                theme="light",
                timezone="Asia/Dhaka",
            )
            db.add(admin)
            db.commit()
            db.refresh(admin)
            db.add(UserSetting(user_id=admin.id, daily_schedule=default_schedule()))
            db.commit()
        elif (admin.role or "student") != "admin":
            admin.role = "admin"
            db.commit()

        # seed base syllabuses
        for s in SYLLABUS_SEED:
            _seed_syllabus(db, s)

        # seed target examinations and their syllabuses
        for idx, item in enumerate(TARGET_EXAM_SEED):
            syl = None
            if item.get("syllabus"):
                syl = _seed_syllabus(db, item["syllabus"])
            elif item.get("syllabus_slug"):
                syl = db.query(Syllabus).filter(Syllabus.slug == item["syllabus_slug"]).first()
            exam = db.query(TargetExam).filter(TargetExam.slug == item["slug"]).first()
            if not exam:
                exam = TargetExam(
                    name=item["name"], slug=item["slug"], category=item.get("category", "government"),
                    grade=item.get("grade", ""), organization=item.get("organization", ""),
                    description=item.get("description", ""), source=item.get("source", ""),
                    exam_date=item.get("exam_date"), syllabus_id=syl.id if syl else None,
                    order=idx, is_active=True,
                )
                db.add(exam)
                db.commit()
                db.refresh(exam)
            elif not exam.syllabus_id and syl:
                exam.syllabus_id = syl.id
                db.commit()

        default_ids = [e.id for e in db.query(TargetExam).filter(TargetExam.slug.in_(DEFAULT_TARGET_SLUGS), TargetExam.is_active == True).all()]
        for u in db.query(User).all():
            setting = db.query(UserSetting).filter(UserSetting.user_id == u.id).first()
            if not setting:
                setting = UserSetting(user_id=u.id, daily_schedule=default_schedule())
                db.add(setting)
                db.commit()
            if not setting.target_exam_ids:
                setting.target_exam_ids = default_ids
                db.commit()
            if not db.query(UserTargetExam).filter(UserTargetExam.user_id == u.id).count() and default_ids:
                for eid in default_ids:
                    db.add(UserTargetExam(user_id=u.id, target_exam_id=eid))
                db.commit()

        # seed question bank
        if db.query(QuestionBank).count() == 0:
            for q in QUESTION_SEED:
                # try to resolve topic
                topic_id = None
                if q.get("topic_name"):
                    topic = db.query(Topic).filter(Topic.name == q["topic_name"]).first()
                    if topic:
                        topic_id = topic.id
                        q_subject = topic.subject.name if topic.subject else q.get("subject_name", "")
                    else:
                        q_subject = q.get("subject_name", "")
                else:
                    q_subject = q.get("subject_name", "")
                db.add(QuestionBank(
                    topic_id=topic_id,
                    subject_name=q_subject,
                    exam_category=q.get("exam_category", "general"),
                    question_type=q.get("question_type", "mcq"),
                    difficulty=q.get("difficulty", "medium"),
                    question_text=q["question_text"],
                    options=q.get("options", []),
                    correct_answer=q.get("correct_answer", ""),
                    explanation=q.get("explanation", ""),
                    marks=q.get("marks", 1),
                    source=q.get("source", "seed"),
                ))
            db.commit()
    finally:
        db.close()


def default_schedule():
    return [
        {"start": "06:30", "end": "07:00", "label": "Morning preparation", "type": "personal"},
        {"start": "07:00", "end": "17:00", "label": "Office / Job", "type": "work"},
        {"start": "17:00", "end": "17:45", "label": "Rest and refreshment", "type": "break"},
        {"start": "17:45", "end": "19:15", "label": "Main Study Session 1", "type": "study"},
        {"start": "19:15", "end": "19:45", "label": "Dinner and break", "type": "break"},
        {"start": "19:45", "end": "20:45", "label": "Main Study Session 2", "type": "study"},
        {"start": "20:45", "end": "21:00", "label": "Exam preparation", "type": "revision"},
        {"start": "21:00", "end": "22:00", "label": "AI-Powered Daily Examination", "type": "exam"},
        {"start": "22:00", "end": "22:30", "label": "Result review and mistake analysis", "type": "review"},
        {"start": "22:30", "end": "23:30", "label": "BCS / General Knowledge / Revision", "type": "study"},
        {"start": "23:30", "end": "00:00", "label": "Quick revision and next-day planning", "type": "revision"},
        {"start": "00:00", "end": "00:30", "label": "Relaxation and sleep preparation", "type": "personal"},
        {"start": "00:30", "end": "06:30", "label": "Sleep", "type": "sleep"},
    ]
