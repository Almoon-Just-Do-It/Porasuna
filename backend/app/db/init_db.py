from app.db.session import SessionLocal, engine, Base
from app.models.models import User, UserSetting, Syllabus, Subject, Topic, QuestionBank
from app.core.security import hash_password
from app.data.seed_data import SYLLABUS_SEED, QUESTION_SEED


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # default user
        if not db.query(User).filter(User.email == "admin@local.app").first():
            user = User(
                email="admin@local.app",
                name="Admin",
                hashed_password=hash_password("admin123"),
                language="en",
                theme="light",
                timezone="Asia/Dhaka",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            db.add(UserSetting(user_id=user.id, daily_schedule=default_schedule()))
            db.commit()

        # seed syllabuses
        for s in SYLLABUS_SEED:
            existing = db.query(Syllabus).filter(Syllabus.slug == s["slug"]).first()
            if existing:
                continue
            syl = Syllabus(name=s["name"], slug=s["slug"], description=s.get("description", ""), source=s.get("source", ""))
            db.add(syl)
            db.commit()
            db.refresh(syl)
            for si, subj in enumerate(s.get("subjects", [])):
                subject = Subject(syllabus_id=syl.id, name=subj["name"], marks=subj.get("marks", 0), category=subj.get("category", ""), order=si)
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
