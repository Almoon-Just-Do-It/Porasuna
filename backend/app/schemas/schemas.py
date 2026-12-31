from datetime import datetime, date
from typing import Optional, List, Any
from pydantic import BaseModel, EmailStr, Field


# Auth
class UserCreate(BaseModel):
    email: EmailStr
    name: str = "User"
    password: str = Field(min_length=6)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: EmailStr
    name: str
    role: str = "student"
    language: str
    theme: str
    timezone: str

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# Settings
class SettingsUpdate(BaseModel):
    name: Optional[str] = None
    language: Optional[str] = None
    theme: Optional[str] = None
    timezone: Optional[str] = None
    daily_schedule: Optional[dict] = None
    target_exam: Optional[str] = None
    study_hours_per_day: Optional[float] = None
    exam_time: Optional[str] = None
    exam_duration_minutes: Optional[int] = None
    notifications_enabled: Optional[bool] = None
    negative_marking_default: Optional[float] = None
    target_exam_ids: Optional[List[int]] = None


class SettingsOut(BaseModel):
    name: str
    language: str
    theme: str
    timezone: str
    daily_schedule: Any
    target_exam: str
    target_exam_ids: List[int] = []
    study_hours_per_day: float
    exam_time: str
    exam_duration_minutes: int
    notifications_enabled: bool
    negative_marking_default: float


# Syllabus
class TopicOut(BaseModel):
    id: int
    subject_id: int
    parent_id: Optional[int]
    name: str
    description: str
    reference: str
    estimated_minutes: int
    priority: int
    order: int
    status: str = "pending"
    completion_percent: float = 0

    class Config:
        from_attributes = True


class SubjectOut(BaseModel):
    id: int
    syllabus_id: int
    name: str
    marks: float
    category: str
    order: int
    topics: List[TopicOut] = []
    completion_percent: float = 0

    class Config:
        from_attributes = True


class SyllabusOut(BaseModel):
    id: int
    name: str
    slug: str
    description: str
    source: str
    subjects: List[SubjectOut] = []
    completion_percent: float = 0

    class Config:
        from_attributes = True


class TopicCreate(BaseModel):
    subject_id: int
    name: str
    description: str = ""
    reference: str = ""
    estimated_minutes: int = 60
    priority: int = 2
    parent_id: Optional[int] = None


class TopicUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    reference: Optional[str] = None
    estimated_minutes: Optional[int] = None
    priority: Optional[int] = None


class TopicProgressUpdate(BaseModel):
    status: str
    completion_percent: Optional[float] = None
    notes: Optional[str] = None


# Target examinations (admin-managed)
class SubjectIn(BaseModel):
    name: str
    marks: float = 0
    category: str = ""
    order: int = 0
    topics: List[dict] = []


class TargetExamCreate(BaseModel):
    name: str
    category: str = "government"
    grade: str = ""
    organization: str = ""
    description: str = ""
    exam_date: Optional[date] = None
    source: str = ""
    slug: Optional[str] = None
    syllabus_name: Optional[str] = None
    subjects: List[SubjectIn] = []


class TargetExamUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    grade: Optional[str] = None
    organization: Optional[str] = None
    description: Optional[str] = None
    exam_date: Optional[date] = None
    source: Optional[str] = None
    is_active: Optional[bool] = None
    order: Optional[int] = None


class TargetExamOut(BaseModel):
    id: int
    name: str
    slug: str
    category: str
    grade: str
    organization: str
    description: str
    exam_date: Optional[date]
    source: str
    is_active: bool
    syllabus_id: Optional[int]
    syllabus_name: Optional[str] = None
    subject_count: int = 0
    topic_count: int = 0
    completion_percent: float = 0
    selected: bool = False

    class Config:
        from_attributes = True


class TargetExamSelection(BaseModel):
    target_exam_ids: List[int] = []


class RoadmapOut(BaseModel):
    selected_exams: List[dict]
    common_subjects: List[dict]
    common_topics: List[dict]
    priority_topics: List[dict]
    syllabus_progress: List[dict]
    weak_areas: List[dict]
    weekly_plan: List[dict]
    monthly_phases: List[dict]
    next_up: List[dict]
    daily_hours: float
    summary: str


# Study plan
class SessionOut(BaseModel):
    id: int
    plan_day_id: int
    topic_id: Optional[int]
    title: str
    session_type: str
    start_time: str
    end_time: str
    planned_minutes: int
    actual_minutes: int
    status: str
    notes: str
    order: int

    class Config:
        from_attributes = True


class DayTopicOut(BaseModel):
    id: Optional[int] = None
    name: str
    subject: str = ""
    syllabus: str = ""
    exam_count: int = 1
    priority: int = 2
    estimated_minutes: int = 45


class PlanDayOut(BaseModel):
    id: int
    day_number: int
    plan_date: Optional[date]
    title: str
    focus: str
    status: str
    notes: str
    phase: str = ""
    week: Optional[int] = None
    shared: bool = False
    target_exam_ids: List[int] = []
    topics: List[DayTopicOut] = []
    sessions: List[SessionOut] = []
    completion_percent: float = 0

    class Config:
        from_attributes = True


class SessionUpdate(BaseModel):
    status: Optional[str] = None
    actual_minutes: Optional[int] = None
    notes: Optional[str] = None


class PlanGenerateRequest(BaseModel):
    start_date: Optional[date] = None
    days: int = 30
    target_exam: str = "both"
    target_exam_ids: Optional[List[int]] = None


# Exams
class QuestionOut(BaseModel):
    id: int
    exam_id: int
    topic_id: Optional[int]
    subject_name: str
    question_type: str
    difficulty: str
    question_text: str
    options: list
    marks: float
    negative_mark: float
    order: int
    # correct_answer/explanation hidden until submitted

    class Config:
        from_attributes = True


class QuestionReviewOut(QuestionOut):
    correct_answer: str
    explanation: str
    user_answer: Optional[str] = None
    selected_option: Optional[str] = None
    is_correct: Optional[bool] = None
    marks_awarded: float = 0
    ai_feedback: str = ""


class ExamOut(BaseModel):
    id: int
    exam_type: str
    title: str
    exam_date: Optional[date]
    scheduled_at: Optional[datetime]
    duration_minutes: int
    total_marks: float
    negative_marking: float
    status: str
    started_at: Optional[datetime]
    submitted_at: Optional[datetime]
    plan_day_id: Optional[int]
    model_test_number: Optional[int]
    questions: List[QuestionOut] = []

    class Config:
        from_attributes = True


class ExamListOut(BaseModel):
    id: int
    exam_type: str
    title: str
    exam_date: Optional[date]
    scheduled_at: Optional[datetime]
    duration_minutes: int
    total_marks: float
    status: str
    model_test_number: Optional[int]
    obtained_marks: Optional[float] = None

    class Config:
        from_attributes = True


class AnswerSubmit(BaseModel):
    question_id: int
    answer_text: str = ""
    selected_option: str = ""


class ExamSubmitRequest(BaseModel):
    answers: List[AnswerSubmit]


class ExamResultOut(BaseModel):
    id: int
    exam_id: int
    total_marks: float
    obtained_marks: float
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    accuracy: float
    time_taken_seconds: int
    subject_breakdown: dict
    weak_topics: list
    recommendations: str
    created_at: datetime

    class Config:
        from_attributes = True


class ExamReviewOut(BaseModel):
    exam: ExamListOut
    result: Optional[ExamResultOut]
    questions: List[QuestionReviewOut]


# Jobs
class JobCircularCreate(BaseModel):
    source: str = "manual"
    source_url: str = ""
    organization: str = ""
    title: str
    category: str = ""
    job_type: str = ""
    location: str = ""
    qualification: str = ""
    experience: str = ""
    salary: str = ""
    deadline: Optional[date] = None
    published_date: Optional[date] = None
    description: str = ""


class JobCircularOut(JobCircularCreate):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class JobApplicationCreate(BaseModel):
    circular_id: Optional[int] = None
    organization: str = ""
    position: str
    circular_url: str = ""
    application_date: Optional[date] = None
    deadline: Optional[date] = None
    tracking_id: str = ""
    exam_date: Optional[date] = None
    admit_card_status: str = "not_published"
    status: str = "Interested"
    notes: str = ""
    documents: list = []


class JobApplicationUpdate(BaseModel):
    organization: Optional[str] = None
    position: Optional[str] = None
    circular_url: Optional[str] = None
    application_date: Optional[date] = None
    deadline: Optional[date] = None
    tracking_id: Optional[str] = None
    exam_date: Optional[date] = None
    admit_card_status: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None
    documents: Optional[list] = None


class JobApplicationOut(JobApplicationCreate):
    id: int
    user_id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Notifications
class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    type: str
    is_read: bool
    link: str
    created_at: datetime

    class Config:
        from_attributes = True


# Dashboard / analytics
class DashboardOut(BaseModel):
    today: dict
    progress: dict
    exam: dict
    jobs: dict
    streak: dict
    recommendations: list
    upcoming_deadlines: list
    recent_results: list
    roadmap: dict = {}


# AI chat
class ChatRequest(BaseModel):
    message: str
    context: Optional[str] = None


class ChatResponse(BaseModel):
    reply: str
    source_based: bool = False
