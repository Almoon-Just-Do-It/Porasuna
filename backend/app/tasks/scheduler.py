from datetime import datetime, date
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from zoneinfo import ZoneInfo
from app.db.session import SessionLocal
from app.models.models import User, UserSetting, Notification, Exam, StudyPlanDay
from app.services.exam_service import generate_daily_exam

scheduler = None


def _tz():
    try:
        return ZoneInfo("Asia/Dhaka")
    except Exception:
        return None


def generate_daily_exams_job():
    db = SessionLocal()
    try:
        users = db.query(User).all()
        for u in users:
            try:
                setting = db.query(UserSetting).filter(UserSetting.user_id == u.id).first()
                enabled = setting.notifications_enabled if setting else True
                today = datetime.now(_tz() or ZoneInfo("UTC")).date()
                plan_day = db.query(StudyPlanDay).filter(StudyPlanDay.user_id == u.id, StudyPlanDay.plan_date == today).first()
                exam, created = generate_daily_exam(db, u.id, today, plan_day)
                if created and enabled:
                    db.add(Notification(user_id=u.id, title="Daily exam is ready",
                                        message=f"Your daily exam for {today.isoformat()} has been generated. It starts at 9:00 PM (Asia/Dhaka).",
                                        type="exam", link=f"/exams/{exam.id}"))
                    db.commit()
            except Exception as e:
                # don't silently skip; record notification
                try:
                    db.add(Notification(user_id=u.id, title="Exam generation issue",
                                        message=f"Automatic exam generation failed: {e}. You can generate manually from Daily Exam page.",
                                        type="warning", link="/exams"))
                    db.commit()
                except Exception:
                    db.rollback()
    finally:
        db.close()


def start_scheduler():
    global scheduler
    if scheduler:
        return scheduler
    tz = _tz()
    scheduler = BackgroundScheduler(timezone=tz)
    # Generate at 21:00 Asia/Dhaka daily
    scheduler.add_job(generate_daily_exams_job, CronTrigger(hour=21, minute=0, timezone=tz), id="daily_exam", replace_existing=True)
    # Also run a morning check to ensure plan/day exists (lightweight)
    scheduler.add_job(generate_daily_exams_job, CronTrigger(hour=8, minute=0, timezone=tz), id="daily_exam_morning_check", replace_existing=True)
    scheduler.start()
    return scheduler


def stop_scheduler():
    global scheduler
    if scheduler:
        scheduler.shutdown(wait=False)
        scheduler = None
