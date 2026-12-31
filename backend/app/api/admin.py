from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.db.init_db import slugify
from app.models.models import User, Syllabus, Subject, Topic, TopicProgress, TargetExam, UserTargetExam
from app.schemas.schemas import TargetExamCreate, TargetExamUpdate
from app.core.security import get_current_admin

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _exam_out(exam: TargetExam, user_id: int, db: Session) -> dict:
    syl = exam.syllabus
    subjects = sorted(syl.subjects, key=lambda x: x.order) if syl else []
    topics = [t for sub in subjects for t in sub.topics]
    done = 0
    if topics:
        ids = [t.id for t in topics]
        done = db.query(TopicProgress).filter(
            TopicProgress.user_id == user_id,
            TopicProgress.topic_id.in_(ids),
            TopicProgress.status == "completed",
        ).count()
    return {
        "id": exam.id, "name": exam.name, "slug": exam.slug, "category": exam.category,
        "grade": exam.grade, "organization": exam.organization, "description": exam.description,
        "exam_date": exam.exam_date, "source": exam.source, "is_active": exam.is_active,
        "syllabus_id": exam.syllabus_id,
        "syllabus_name": syl.name if syl else None,
        "subject_count": len(subjects),
        "topic_count": len(topics),
        "completion_percent": round(done * 100 / len(topics), 1) if topics else 0,
    }


@router.get("/exams")
def list_exams(db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    exams = db.query(TargetExam).order_by(TargetExam.order, TargetExam.id).all()
    return [_exam_out(e, admin.id, db) for e in exams]


@router.post("/exams")
def create_exam(payload: TargetExamCreate, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    slug = (payload.slug or slugify(payload.name)).strip()
    if db.query(TargetExam).filter(TargetExam.slug == slug).first():
        raise HTTPException(status_code=400, detail="An examination with this name/slug already exists")
    syl = None
    syl_slug = slugify(payload.syllabus_name or payload.name) + "-syllabus"
    if not db.query(Syllabus).filter(Syllabus.slug == syl_slug).first():
        syl = Syllabus(
            name=payload.syllabus_name or f"{payload.name} Syllabus",
            slug=syl_slug,
            description=payload.description,
            source=payload.source or "Admin-created syllabus",
        )
        db.add(syl)
        db.commit()
        db.refresh(syl)
        for si, subj in enumerate(payload.subjects):
            subject = Subject(syllabus_id=syl.id, name=subj.name, marks=subj.marks,
                              category=subj.category, order=getattr(subj, "order", si))
            db.add(subject)
            db.commit()
            db.refresh(subject)
            for ti, t in enumerate(subj.topics if hasattr(subj, "topics") else []):
                if isinstance(t, str):
                    t = {"name": t}
                db.add(Topic(
                    subject_id=subject.id, name=t.get("name", ""), description=t.get("description", ""),
                    reference=t.get("reference", ""), estimated_minutes=t.get("estimated_minutes", 60),
                    priority=t.get("priority", 2), order=ti,
                ))
            db.commit()
    else:
        syl = db.query(Syllabus).filter(Syllabus.slug == syl_slug).first()
    order = db.query(TargetExam).count()
    exam = TargetExam(
        name=payload.name, slug=slug, category=payload.category, grade=payload.grade,
        organization=payload.organization, description=payload.description,
        exam_date=payload.exam_date, source=payload.source, syllabus_id=syl.id if syl else None,
        order=order, is_active=True,
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return _exam_out(exam, admin.id, db)


@router.put("/exams/{exam_id}")
def update_exam(exam_id: int, payload: TargetExamUpdate, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    exam = db.query(TargetExam).filter(TargetExam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(exam, k, v)
    db.commit()
    db.refresh(exam)
    return _exam_out(exam, admin.id, db)


@router.delete("/exams/{exam_id}")
def delete_exam(exam_id: int, delete_syllabus: bool = Query(False), db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    exam = db.query(TargetExam).filter(TargetExam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    syl_id = exam.syllabus_id
    db.delete(exam)
    db.commit()
    if delete_syllabus and syl_id:
        remaining = db.query(TargetExam).filter(TargetExam.syllabus_id == syl_id).count()
        if remaining == 0:
            syl = db.query(Syllabus).filter(Syllabus.id == syl_id).first()
            if syl:
                db.delete(syl)
                db.commit()
    return {"ok": True}


@router.post("/exams/{exam_id}/subjects")
def add_subject(exam_id: int, payload: dict, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    exam = db.query(TargetExam).filter(TargetExam.id == exam_id).first()
    if not exam or not exam.syllabus_id:
        raise HTTPException(status_code=404, detail="Examination syllabus not found")
    order = db.query(Subject).filter(Subject.syllabus_id == exam.syllabus_id).count()
    sub = Subject(
        syllabus_id=exam.syllabus_id, name=payload["name"], marks=payload.get("marks", 0),
        category=payload.get("category", ""), order=payload.get("order", order),
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return {"id": sub.id, "syllabus_id": sub.syllabus_id, "name": sub.name,
            "marks": sub.marks, "category": sub.category, "order": sub.order, "topics": []}


@router.put("/subjects/{subject_id}")
def update_subject(subject_id: int, payload: dict, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    sub = db.query(Subject).filter(Subject.id == subject_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Subject not found")
    for k in ("name", "marks", "category", "order"):
        if k in payload and payload[k] is not None:
            setattr(sub, k, payload[k])
    db.commit()
    db.refresh(sub)
    return {"id": sub.id, "syllabus_id": sub.syllabus_id, "name": sub.name,
            "marks": sub.marks, "category": sub.category, "order": sub.order}


@router.delete("/subjects/{subject_id}")
def delete_subject(subject_id: int, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    sub = db.query(Subject).filter(Subject.id == subject_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Subject not found")
    db.delete(sub)
    db.commit()
    return {"ok": True}


@router.post("/subjects/{subject_id}/topics")
def add_topic(subject_id: int, payload: dict, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    sub = db.query(Subject).filter(Subject.id == subject_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Subject not found")
    order = db.query(Topic).filter(Topic.subject_id == subject_id).count()
    t = Topic(
        subject_id=subject_id, name=payload["name"], description=payload.get("description", ""),
        reference=payload.get("reference", ""), estimated_minutes=payload.get("estimated_minutes", 60),
        priority=payload.get("priority", 2), parent_id=payload.get("parent_id"), order=payload.get("order", order),
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return {"id": t.id, "subject_id": t.subject_id, "name": t.name, "priority": t.priority,
            "estimated_minutes": t.estimated_minutes, "status": "pending", "completion_percent": 0}


@router.put("/topics/{topic_id}")
def update_topic(topic_id: int, payload: dict, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    t = db.query(Topic).filter(Topic.id == topic_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Topic not found")
    for k in ("name", "description", "reference", "estimated_minutes", "priority", "order"):
        if k in payload and payload[k] is not None:
            setattr(t, k, payload[k])
    db.commit()
    db.refresh(t)
    return {"id": t.id, "subject_id": t.subject_id, "name": t.name, "priority": t.priority,
            "estimated_minutes": t.estimated_minutes}


@router.delete("/topics/{topic_id}")
def delete_topic(topic_id: int, db: Session = Depends(get_db), admin: User = Depends(get_current_admin)):
    t = db.query(Topic).filter(Topic.id == topic_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Topic not found")
    db.delete(t)
    db.commit()
    return {"ok": True}
