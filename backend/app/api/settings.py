from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, UserSetting
from app.schemas.schemas import SettingsUpdate, SettingsOut
from app.core.security import get_current_user
from app.db.init_db import default_schedule

router = APIRouter()


def _get(db: Session, user: User) -> UserSetting:
    s = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if not s:
        s = UserSetting(user_id=user.id, daily_schedule=default_schedule())
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


@router.get("", response_model=SettingsOut)
def get_settings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    s = _get(db, user)
    return SettingsOut(
        name=user.name, language=user.language, theme=user.theme, timezone=user.timezone,
        daily_schedule=s.daily_schedule or default_schedule(), target_exam=s.target_exam,
        study_hours_per_day=s.study_hours_per_day, exam_time=s.exam_time,
        exam_duration_minutes=s.exam_duration_minutes, notifications_enabled=s.notifications_enabled,
        negative_marking_default=s.negative_marking_default,
    )


@router.put("", response_model=SettingsOut)
def update_settings(payload: SettingsUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    s = _get(db, user)
    data = payload.model_dump(exclude_unset=True)
    for field in ["name", "language", "theme", "timezone"]:
        if field in data and data[field] is not None:
            setattr(user, field, data[field])
    for field in ["daily_schedule", "target_exam", "study_hours_per_day", "exam_time", "exam_duration_minutes", "notifications_enabled", "negative_marking_default"]:
        if field in data and data[field] is not None:
            setattr(s, field, data[field])
    db.commit()
    db.refresh(user)
    db.refresh(s)
    return get_settings(db, user)
