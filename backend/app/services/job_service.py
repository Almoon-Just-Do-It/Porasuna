from datetime import datetime
import httpx
from sqlalchemy.orm import Session
from app.models.models import JobCircular, Notification

# Job monitoring: respects ToS/robots by only using simple public page fetch when possible.
# Many target sites are dynamic/protected; we provide safe manual entry + best-effort metadata fetch
# and never bypass CAPTCHA/auth/anti-bot.


def list_circulars(db: Session, category: str = None, q: str = None, job_type: str = None):
    query = db.query(JobCircular).filter(JobCircular.is_active == True)
    if category:
        query = query.filter(JobCircular.category == category)
    if job_type:
        query = query.filter(JobCircular.job_type.ilike(f"%{job_type}%"))
    if q:
        like = f"%{q}%"
        query = query.filter((JobCircular.title.ilike(like)) | (JobCircular.organization.ilike(like)))
    return query.order_by(JobCircular.created_at.desc()).limit(200).all()


def create_manual_circular(db: Session, data: dict):
    # dedupe by source+external_id or by title+org+deadline
    ext = data.get("external_id") or f"manual-{abs(hash((data.get('title',''), data.get('organization',''), str(data.get('deadline'))))) }"
    existing = db.query(JobCircular).filter(JobCircular.source == data.get("source", "manual"), JobCircular.external_id == ext).first()
    if existing:
        return existing, False
    c = JobCircular(**data)
    c.external_id = ext
    db.add(c)
    db.commit()
    db.refresh(c)
    return c, True


def seed_job_sources(db: Session):
    """Create source placeholder entries (not fake circulars) as helpful links if none exist."""
    # We do NOT fabricate job circulars. Provide nothing fake; users add real circulars manually.
    return 0


async def check_source_reachable(url: str) -> dict:
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": "SmartCareerManager/1.0 (personal use)"}) as client:
            r = await client.get(url)
            return {"url": url, "ok": r.status_code < 400, "status": r.status_code}
    except Exception as e:
        return {"url": url, "ok": False, "error": str(e)}
