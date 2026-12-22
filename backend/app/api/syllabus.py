from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, Syllabus, Subject, Topic, TopicProgress
from app.schemas.schemas import SyllabusOut, SubjectOut, TopicOut, TopicCreate, TopicUpdate, TopicProgressUpdate
from app.core.security import get_current_user

router = APIRouter()


def _topic_out(topic: Topic, progress_map: dict) -> dict:
    p = progress_map.get(topic.id)
    return {
        "id": topic.id, "subject_id": topic.subject_id, "parent_id": topic.parent_id,
        "name": topic.name, "description": topic.description, "reference": topic.reference,
        "estimated_minutes": topic.estimated_minutes, "priority": topic.priority, "order": topic.order,
        "status": p.status if p else "pending",
        "completion_percent": p.completion_percent if p else 0,
    }


@router.get("", response_model=list[SyllabusOut])
def list_syllabuses(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    syllabuses = db.query(Syllabus).order_by(Syllabus.id).all()
    prog = db.query(TopicProgress).filter(TopicProgress.user_id == user.id).all()
    pmap = {p.topic_id: p for p in prog}
    result = []
    for s in syllabuses:
        subs_out = []
        s_total = s_done = 0
        for sub in sorted(s.subjects, key=lambda x: x.order):
            tops = []
            sub_total = sub_done = 0
            for t in sorted(sub.topics, key=lambda x: x.order):
                td = _topic_out(t, pmap)
                tops.append(td)
                sub_total += 1
                s_total += 1
                if td["status"] == "completed":
                    sub_done += 1
                    s_done += 1
            subs_out.append({
                "id": sub.id, "syllabus_id": sub.syllabus_id, "name": sub.name, "marks": sub.marks,
                "category": sub.category, "order": sub.order, "topics": tops,
                "completion_percent": round(sub_done * 100 / sub_total, 1) if sub_total else 0,
            })
        result.append({
            "id": s.id, "name": s.name, "slug": s.slug, "description": s.description, "source": s.source,
            "subjects": subs_out,
            "completion_percent": round(s_done * 100 / s_total, 1) if s_total else 0,
        })
    return result


@router.post("/topics", response_model=TopicOut)
def create_topic(payload: TopicCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    subject = db.query(Subject).filter(Subject.id == payload.subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
    t = Topic(subject_id=payload.subject_id, name=payload.name, description=payload.description,
              reference=payload.reference, estimated_minutes=payload.estimated_minutes,
              priority=payload.priority, parent_id=payload.parent_id)
    db.add(t)
    db.commit()
    db.refresh(t)
    return _topic_out(t, {})


@router.put("/topics/{topic_id}", response_model=TopicOut)
def update_topic(topic_id: int, payload: TopicUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    t = db.query(Topic).filter(Topic.id == topic_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Topic not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    db.commit()
    db.refresh(t)
    prog = db.query(TopicProgress).filter(TopicProgress.user_id == user.id, TopicProgress.topic_id == t.id).first()
    return _topic_out(t, {t.id: prog} if prog else {})


@router.put("/topics/{topic_id}/progress")
def update_progress(topic_id: int, payload: TopicProgressUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    t = db.query(Topic).filter(Topic.id == topic_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Topic not found")
    p = db.query(TopicProgress).filter(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id).first()
    if not p:
        p = TopicProgress(user_id=user.id, topic_id=topic_id)
        db.add(p)
    p.status = payload.status
    if payload.completion_percent is not None:
        p.completion_percent = payload.completion_percent
    else:
        p.completion_percent = 100 if payload.status == "completed" else (50 if payload.status == "ongoing" else 0)
    if payload.notes is not None:
        p.notes = payload.notes
    # guard: completed requires explicit status; we honor it but caller must set intentionally
    db.commit()
    return {"ok": True, "status": p.status, "completion_percent": p.completion_percent}


@router.get("/overlaps")
def get_overlaps(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    # simple overlap detection by normalized topic name tokens
    topics = db.query(Topic).join(Subject).join(Syllabus).all()
    buckets = {}
    for t in topics:
        key = " ".join(t.name.lower().replace("-", " ").replace("(", " ").replace(")", " ").split())[:50]
        # use a coarse key: first 3 significant words
        words = [w for w in key.split() if len(w) > 3][:3]
        k = " ".join(words)
        if not k:
            continue
        buckets.setdefault(k, []).append({
            "topic": t.name, "subject": t.subject.name, "syllabus": t.subject.syllabus.name
        })
    overlaps = [v for v in buckets.values() if len({x['syllabus'] for x in v}) > 1]
    return overlaps[:50]
