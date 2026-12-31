from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Text, Boolean, DateTime, Date, ForeignKey, Float, JSON, UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.db.session import Base


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(255), default="User")
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), default="student", index=True)  # admin | student
    language = Column(String(10), default="en")  # en | bn
    theme = Column(String(10), default="light")  # light | dark
    timezone = Column(String(64), default="Asia/Dhaka")
    created_at = Column(DateTime, default=datetime.utcnow)

    settings = relationship("UserSetting", back_populates="user", uselist=False, cascade="all,delete")
    target_exams = relationship("UserTargetExam", back_populates="user", cascade="all,delete")


class UserSetting(Base):
    __tablename__ = "user_settings"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    daily_schedule = Column(JSON, default=dict)  # customizable schedule blocks
    target_exam = Column(String(64), default="both")  # bangladesh_bank | bcs | both
    study_hours_per_day = Column(Float, default=4.0)
    exam_time = Column(String(10), default="21:00")
    exam_duration_minutes = Column(Integer, default=60)
    notifications_enabled = Column(Boolean, default=True)
    negative_marking_default = Column(Float, default=0.0)

    user = relationship("User", back_populates="settings")
    target_exam_ids = Column(JSON, default=list)


class Syllabus(Base):
    __tablename__ = "syllabuses"
    id = Column(Integer, primary_key=True)
    name = Column(String(255), nullable=False)  # Bangladesh Bank, BCS, Cloud IT Solution
    slug = Column(String(100), unique=True, nullable=False)
    description = Column(Text, default="")
    source = Column(String(255), default="")

    subjects = relationship("Subject", back_populates="syllabus", cascade="all,delete")
    target_exams = relationship("TargetExam", back_populates="syllabus", cascade="all,delete")


class TargetExam(Base):
    __tablename__ = "target_exams"
    id = Column(Integer, primary_key=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(120), unique=True, nullable=False)
    category = Column(String(64), default="government")  # government | bank | private_bank | corporate | other
    grade = Column(String(40), default="")
    organization = Column(String(255), default="")
    description = Column(Text, default="")
    exam_date = Column(Date, nullable=True)
    source = Column(String(255), default="")
    is_active = Column(Boolean, default=True)
    syllabus_id = Column(Integer, ForeignKey("syllabuses.id"), nullable=True)
    order = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    syllabus = relationship("Syllabus", back_populates="target_exams")
    user_selections = relationship("UserTargetExam", back_populates="target_exam", cascade="all,delete")


class UserTargetExam(Base):
    __tablename__ = "user_target_exams"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    target_exam_id = Column(Integer, ForeignKey("target_exams.id"), index=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    __table_args__ = (UniqueConstraint("user_id", "target_exam_id", name="uq_user_target_exam"),)

    user = relationship("User", back_populates="target_exams")
    target_exam = relationship("TargetExam", back_populates="user_selections")


class Subject(Base):
    __tablename__ = "subjects"
    id = Column(Integer, primary_key=True)
    syllabus_id = Column(Integer, ForeignKey("syllabuses.id"), index=True)
    name = Column(String(255), nullable=False)
    marks = Column(Float, default=0)
    category = Column(String(100), default="")  # preliminary/written/general
    order = Column(Integer, default=0)

    syllabus = relationship("Syllabus", back_populates="subjects")
    topics = relationship("Topic", back_populates="subject", cascade="all,delete")


class Topic(Base):
    __tablename__ = "topics"
    id = Column(Integer, primary_key=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), index=True)
    parent_id = Column(Integer, ForeignKey("topics.id"), nullable=True)
    name = Column(String(500), nullable=False)
    description = Column(Text, default="")
    reference = Column(String(500), default="")
    estimated_minutes = Column(Integer, default=60)
    priority = Column(Integer, default=2)  # 1=high,2=medium,3=low
    order = Column(Integer, default=0)

    subject = relationship("Subject", back_populates="topics")
    progress = relationship("TopicProgress", back_populates="topic", cascade="all,delete")


class TopicProgress(Base):
    __tablename__ = "topic_progress"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    topic_id = Column(Integer, ForeignKey("topics.id"), index=True)
    status = Column(String(30), default="pending")  # pending, ongoing, completed, revision_required
    completion_percent = Column(Float, default=0)
    notes = Column(Text, default="")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    topic = relationship("Topic", back_populates="progress")
    __table_args__ = (UniqueConstraint("user_id", "topic_id", name="uq_user_topic"),)


class StudyMaterial(Base):
    __tablename__ = "study_materials"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    title = Column(String(255), nullable=False)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    material_type = Column(String(50), default="pdf")  # pdf/book/syllabus
    syllabus_id = Column(Integer, ForeignKey("syllabuses.id"), nullable=True)
    extracted_text = Column(Text, default="")
    uploaded_at = Column(DateTime, default=datetime.utcnow)


class StudyPlanDay(Base):
    __tablename__ = "study_plan_days"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    day_number = Column(Integer, nullable=False)  # 1-30
    plan_date = Column(Date, nullable=True)
    title = Column(String(255), default="")
    focus = Column(String(255), default="")  # e.g. Bangladesh Bank ICT
    status = Column(String(30), default="pending")  # pending,in_progress,completed,missed
    notes = Column(Text, default="")

    sessions = relationship("StudySession", back_populates="plan_day", cascade="all,delete")
    __table_args__ = (UniqueConstraint("user_id", "day_number", name="uq_user_day"),)


class StudySession(Base):
    __tablename__ = "study_sessions"
    id = Column(Integer, primary_key=True)
    plan_day_id = Column(Integer, ForeignKey("study_plan_days.id"), index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    topic_id = Column(Integer, ForeignKey("topics.id"), nullable=True)
    title = Column(String(255), nullable=False)
    session_type = Column(String(50), default="study")  # study,revision,exam,review,break
    start_time = Column(String(10), default="")  # HH:MM
    end_time = Column(String(10), default="")
    planned_minutes = Column(Integer, default=60)
    actual_minutes = Column(Integer, default=0)
    status = Column(String(30), default="pending")  # pending,in_progress,completed,missed
    notes = Column(Text, default="")
    order = Column(Integer, default=0)

    plan_day = relationship("StudyPlanDay", back_populates="sessions")
    topic = relationship("Topic")


class Exam(Base):
    __tablename__ = "exams"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    exam_type = Column(String(30), default="daily")  # daily, model, practice
    title = Column(String(255), nullable=False)
    exam_date = Column(Date, nullable=True)
    scheduled_at = Column(DateTime, nullable=True)
    duration_minutes = Column(Integer, default=60)
    total_marks = Column(Float, default=100)
    negative_marking = Column(Float, default=0.0)  # marks deducted per wrong answer
    status = Column(String(30), default="scheduled")  # scheduled,in_progress,submitted,missed,evaluated
    started_at = Column(DateTime, nullable=True)
    submitted_at = Column(DateTime, nullable=True)
    plan_day_id = Column(Integer, ForeignKey("study_plan_days.id"), nullable=True)
    model_test_number = Column(Integer, nullable=True)  # 1-10 for model tests
    meta = Column(JSON, default=dict)

    questions = relationship("ExamQuestion", back_populates="exam", cascade="all,delete")
    result = relationship("ExamResult", back_populates="exam", uselist=False, cascade="all,delete")


class ExamQuestion(Base):
    __tablename__ = "exam_questions"
    id = Column(Integer, primary_key=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), index=True)
    topic_id = Column(Integer, ForeignKey("topics.id"), nullable=True)
    subject_name = Column(String(255), default="")
    question_type = Column(String(30), default="mcq")  # mcq,short,descriptive,technical,math,writing
    difficulty = Column(String(20), default="medium")  # easy,medium,hard
    question_text = Column(Text, nullable=False)
    options = Column(JSON, default=list)  # list of strings for MCQ
    correct_answer = Column(Text, default="")
    explanation = Column(Text, default="")
    marks = Column(Float, default=1)
    negative_mark = Column(Float, default=0)
    order = Column(Integer, default=0)

    exam = relationship("Exam", back_populates="questions")
    answer = relationship("ExamAnswer", back_populates="question", uselist=False, cascade="all,delete")


class ExamAnswer(Base):
    __tablename__ = "exam_answers"
    id = Column(Integer, primary_key=True)
    question_id = Column(Integer, ForeignKey("exam_questions.id"), unique=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    answer_text = Column(Text, default="")
    selected_option = Column(String(10), default="")  # A/B/C/D
    is_correct = Column(Boolean, nullable=True)
    marks_awarded = Column(Float, default=0)
    ai_feedback = Column(Text, default="")
    answered_at = Column(DateTime, default=datetime.utcnow)

    question = relationship("ExamQuestion", back_populates="answer")


class ExamResult(Base):
    __tablename__ = "exam_results"
    id = Column(Integer, primary_key=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    total_marks = Column(Float, default=0)
    obtained_marks = Column(Float, default=0)
    correct_count = Column(Integer, default=0)
    incorrect_count = Column(Integer, default=0)
    unanswered_count = Column(Integer, default=0)
    accuracy = Column(Float, default=0)
    time_taken_seconds = Column(Integer, default=0)
    subject_breakdown = Column(JSON, default=dict)
    weak_topics = Column(JSON, default=list)
    recommendations = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    exam = relationship("Exam", back_populates="result")


class JobCircular(Base):
    __tablename__ = "job_circulars"
    id = Column(Integer, primary_key=True)
    source = Column(String(100), default="")
    source_url = Column(String(1000), default="")
    external_id = Column(String(255), default="")  # for dedupe
    organization = Column(String(255), default="")
    title = Column(String(500), nullable=False)
    category = Column(String(100), default="")  # government/private/bank
    job_type = Column(String(100), default="")  # IT/ICT/Banking/etc
    location = Column(String(255), default="")
    qualification = Column(Text, default="")
    experience = Column(String(255), default="")
    salary = Column(String(255), default="")
    deadline = Column(Date, nullable=True)
    published_date = Column(Date, nullable=True)
    description = Column(Text, default="")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (UniqueConstraint("source", "external_id", name="uq_source_external"),)


class JobApplication(Base):
    __tablename__ = "job_applications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    circular_id = Column(Integer, ForeignKey("job_circulars.id"), nullable=True)
    organization = Column(String(255), default="")
    position = Column(String(255), nullable=False)
    circular_url = Column(String(1000), default="")
    application_date = Column(Date, nullable=True)
    deadline = Column(Date, nullable=True)
    tracking_id = Column(String(255), default="")
    exam_date = Column(Date, nullable=True)
    admit_card_status = Column(String(100), default="not_published")
    status = Column(String(50), default="Interested")
    notes = Column(Text, default="")
    documents = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, default="")
    type = Column(String(50), default="info")  # info,exam,job,reminder,warning
    is_read = Column(Boolean, default=False)
    link = Column(String(500), default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class QuestionBank(Base):
    """Reusable questions generated/imported for practice & exam generation."""
    __tablename__ = "question_bank"
    id = Column(Integer, primary_key=True)
    topic_id = Column(Integer, ForeignKey("topics.id"), nullable=True)
    subject_name = Column(String(255), default="")
    exam_category = Column(String(50), default="general")  # bangladesh_bank,bcs,general
    question_type = Column(String(30), default="mcq")
    difficulty = Column(String(20), default="medium")
    question_text = Column(Text, nullable=False)
    options = Column(JSON, default=list)
    correct_answer = Column(Text, default="")
    explanation = Column(Text, default="")
    marks = Column(Float, default=1)
    source = Column(String(255), default="seed")
    created_at = Column(DateTime, default=datetime.utcnow)
