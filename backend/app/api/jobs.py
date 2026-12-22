from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, JobCircular, JobApplication, Notification
from app.schemas.schemas import JobCircularCreate, JobCircularOut, JobApplicationCreate, JobApplicationUpdate, JobApplicationOut
from app.core.security import get_current_user
from app.services.job_service import list_circulars, create_manual_circular, check_source_reachable

router = APIRouter()


@router.get("/circulars", response_model=list[JobCircularOut])
def get_circulars(category: str = None, q: str = None, job_type: str = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return list_circulars(db, category=category, q=q, job_type=job_type)


@router.post("/circulars", response_model=JobCircularOut)
def add_circular(payload: JobCircularCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    c, created = create_manual_circular(db, payload.model_dump())
    if created:
        db.add(Notification(user_id=user.id, title="Job circular saved", message=f"{c.title} ({c.organization}) saved.", type="job", link="/jobs"))
        db.commit()
    return c


@router.get("/sources/check")
async def check_sources(user: User = Depends(get_current_user)):
    # only checks reachability of public pages; no scraping/bypass
    urls = [
        "https://alljobs.teletalk.com.bd/",
        "https://erecruitment.bb.org.bd/onlineapp/joblist.php",
        "https://www.bdjobs.com/",
    ]
    results = []
    for u in urls:
        results.append(await check_source_reachable(u))
    return {"results": results, "note": "Automatic extraction is limited for protected/dynamic sites. Use manual 'Add Circular' for reliable tracking. No CAPTCHA/auth bypass is performed."}


# Applications
@router.get("/applications", response_model=list[JobApplicationOut])
def list_applications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(JobApplication).filter(JobApplication.user_id == user.id).order_by(JobApplication.created_at.desc()).all()


@router.post("/applications", response_model=JobApplicationOut)
def create_application(payload: JobApplicationCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    app = JobApplication(user_id=user.id, **payload.model_dump())
    db.add(app)
    db.commit()
    db.refresh(app)
    return app


@router.put("/applications/{app_id}", response_model=JobApplicationOut)
def update_application(app_id: int, payload: JobApplicationUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    app = db.query(JobApplication).filter(JobApplication.id == app_id, JobApplication.user_id == user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(app, k, v)
    db.commit()
    db.refresh(app)
    return app


@router.delete("/applications/{app_id}")
def delete_application(app_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    app = db.query(JobApplication).filter(JobApplication.id == app_id, JobApplication.user_id == user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    db.delete(app)
    db.commit()
    return {"ok": True}
