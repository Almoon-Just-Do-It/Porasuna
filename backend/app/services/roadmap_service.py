import json
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session
from app.models.models import (
    User, UserSetting, TargetExam, UserTargetExam, Syllabus, Subject, Topic, TopicProgress,
    StudyPlanDay, StudySession, ExamResult, Exam,
)
from app.db.init_db import default_schedule, DEFAULT_TARGET_SLUGS


def _today() -> date:
    try:
        return datetime.now(ZoneInfo("Asia/Dhaka")).date()
    except Exception:
        return date.today()


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def _subject_key(name: str) -> str:
    n = _norm(name)
    aliases = {
        "bangla": "bangla", "bengali": "bangla",
        "english": "english", "computer": "ict", "information technology": "ict",
        "information and communication technology": "ict",
        "mathematics": "math", "mathematical reasoning": "math", "quantitative aptitude": "math",
        "general knowledge": "general knowledge", "current affairs": "general knowledge",
        "reasoning": "reasoning", "mental ability": "reasoning", "analytical reasoning": "reasoning",
        "ethics": "ethics", "good governance": "ethics",
    }
    for k, v in aliases.items():
        if k in n:
            return v
    return " ".join(n.split()[:3])


def _topic_key(name: str) -> str:
    words = [w for w in _norm(name).split() if len(w) > 3]
    return " ".join(words[:3]) if words else _norm(name)[:40]


def selected_exam_ids(db: Session, user: User) -> list[int]:
    setting = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if setting and setting.target_exam_ids:
        ids = [int(i) for i in setting.target_exam_ids]
        valid = [e.id for e in db.query(TargetExam).filter(TargetExam.id.in_(ids), TargetExam.is_active == True).all()]
        if valid:
            return valid
    ids = [r.target_exam_id for r in db.query(UserTargetExam).filter(UserTargetExam.user_id == user.id).all()]
    if ids:
        return [e.id for e in db.query(TargetExam).filter(TargetExam.id.in_(ids), TargetExam.is_active == True).all()]
    defaults = db.query(TargetExam).filter(TargetExam.slug.in_(DEFAULT_TARGET_SLUGS), TargetExam.is_active == True).all()
    if defaults:
        return [e.id for e in defaults]
    return [e.id for e in db.query(TargetExam).filter(TargetExam.is_active == True).all()]


def _exams_by_ids(db: Session, ids: list[int]) -> list[TargetExam]:
    if not ids:
        return []
    exams = db.query(TargetExam).filter(TargetExam.id.in_(ids)).all()
    order = {eid: i for i, eid in enumerate(ids)}
    return sorted(exams, key=lambda e: order.get(e.id, 999))


def common_subjects_and_topics(db: Session, exam_ids: list[int]) -> tuple[list[dict], list[dict]]:
    exams = _exams_by_ids(db, exam_ids)
    subject_buckets: dict[str, dict] = {}
    topic_buckets: dict[str, dict] = {}
    for exam in exams:
        syl = exam.syllabus
        if not syl:
            continue
        for sub in syl.subjects:
            skey = _subject_key(sub.name)
            sb = subject_buckets.setdefault(skey, {
                "name": sub.name, "subjects": [], "exams": [], "exam_count": 0, "topic_count": 0,
            })
            if sub.name not in sb["subjects"]:
                sb["subjects"].append(sub.name)
            if exam.name not in sb["exams"]:
                sb["exams"].append(exam.name)
            sb["topic_count"] += len(sub.topics)
            for t in sub.topics:
                tkey = _topic_key(t.name)
                tb = topic_buckets.setdefault(tkey, {
                    "name": t.name, "topic_ids": [], "exams": [], "subject": sub.name, "priority": t.priority,
                })
                if t.id not in tb["topic_ids"]:
                    tb["topic_ids"].append(t.id)
                if exam.name not in tb["exams"]:
                    tb["exams"].append(exam.name)
                tb["priority"] = min(tb["priority"], t.priority)
    common_subjects = [
        {"key": k, "name": v["name"], "subjects": v["subjects"], "exams": v["exams"],
         "exam_count": len(v["exams"]), "topic_count": v["topic_count"]}
        for k, v in subject_buckets.items() if len(v["exams"]) > 1
    ]
    common_subjects.sort(key=lambda x: (-x["exam_count"], -x["topic_count"], x["name"]))
    common_topics = [
        {"key": k, "name": v["name"], "topic_ids": v["topic_ids"], "exams": v["exams"],
         "exam_count": len(v["exams"]), "subject": v["subject"], "priority": v["priority"]}
        for k, v in topic_buckets.items() if len(v["exams"]) > 1
    ]
    common_topics.sort(key=lambda x: (-x["exam_count"], x["priority"], x["name"]))
    return common_subjects[:20], common_topics[:40]


def weak_area_map(db: Session, user_id: int) -> dict[str, float]:
    results = db.query(ExamResult).filter(ExamResult.user_id == user_id).order_by(ExamResult.created_at.desc()).limit(10).all()
    weak: dict[str, float] = {}
    for r in results:
        for w in (r.weak_topics or []):
            key = str(w.get("topic_id") or _topic_key(w.get("name") or ""))
            weak[key] = weak.get(key, 0) + float(w.get("wrong", 1))
        for name, s in (r.subject_breakdown or {}).items():
            if s.get("total", 0) > 0 and s.get("obtained", 0) / s["total"] < 0.6:
                key = _subject_key(name)
                weak[key] = weak.get(key, 0) + 1.5
    return weak


def weighted_topics(db: Session, user: User, exam_ids: list[int]) -> list[dict]:
    exams = _exams_by_ids(db, exam_ids)
    today = _today()
    weak = weak_area_map(db, user.id)
    progress = {p.topic_id: p for p in db.query(TopicProgress).filter(TopicProgress.user_id == user.id).all()}
    topic_buckets: dict[str, dict] = {}
    exam_count = max(1, len(exams))

    for exam in exams:
        syl = exam.syllabus
        if not syl:
            continue
        urgency = 1.0
        if exam.exam_date:
            days_left = (exam.exam_date - today).days
            if days_left <= 7:
                urgency = 1.6
            elif days_left <= 30:
                urgency = 1.3
        for sub in syl.subjects:
            marks_weight = 1.0 + min(1.0, (sub.marks or 0) / 100.0)
            for t in sub.topics:
                key = _topic_key(t.name)
                b = topic_buckets.setdefault(key, {
                    "id": t.id, "topic_ids": [], "name": t.name, "subject": sub.name,
                    "syllabus": syl.name, "syllabus_id": syl.id, "exam_names": [],
                    "exam_count": 0, "priority": t.priority, "estimated_minutes": t.estimated_minutes or 45,
                    "marks": sub.marks or 0, "score": 0.0,
                })
                if t.id not in b["topic_ids"]:
                    b["topic_ids"].append(t.id)
                if exam.name not in b["exam_names"]:
                    b["exam_names"].append(exam.name)
                b["exam_count"] = len(b["exam_names"])
                b["priority"] = min(b["priority"], t.priority)
                b["estimated_minutes"] = min(b["estimated_minutes"], t.estimated_minutes or 45)
                b["urgency"] = max(b.get("urgency", 1.0), urgency)

    out = []
    for b in topic_buckets.values():
        p = progress.get(b["id"])
        status = p.status if p else "pending"
        priority_score = {1: 3.0, 2: 2.0, 3: 1.0}.get(b["priority"], 2.0)
        overlap_score = 1.0 + 0.75 * (b["exam_count"] - 1) / max(1, exam_count - 1) if exam_count > 1 else 1.0
        marks_score = 1.0 + min(1.0, (b["marks"] or 0) / 100.0)
        weak_score = 1.0 + min(2.5, weak.get(str(b["id"]), 0) + weak.get(_topic_key(b["name"]), 0) + weak.get(_subject_key(b["subject"]), 0))
        status_score = {"revision_required": 2.0, "ongoing": 1.5, "pending": 1.0, "completed": 0.25}.get(status, 1.0)
        b["status"] = status
        b["score"] = round(priority_score * overlap_score * marks_score * weak_score * status_score * b.get("urgency", 1.0), 3)
        out.append(b)
    out.sort(key=lambda x: (-x["score"], x["priority"], x["name"]))
    return out


def syllabus_progress(db: Session, user: User, exam_ids: list[int]) -> list[dict]:
    exams = _exams_by_ids(db, exam_ids)
    pmap = {p.topic_id: p for p in db.query(TopicProgress).filter(TopicProgress.user_id == user.id).all()}
    out = []
    for exam in exams:
        syl = exam.syllabus
        if not syl:
            continue
        subs = sorted(syl.subjects, key=lambda x: x.order)
        total = sum(len(s.topics) for s in subs)
        done = sum(1 for s in subs for t in s.topics if (t.id in pmap and pmap[t.id].status == "completed"))
        weak = sum(1 for s in subs for t in s.topics if (t.id in pmap and pmap[t.id].status == "revision_required"))
        sub_stats = []
        for s in subs:
            st = sum(1 for t in s.topics if (t.id in pmap and pmap[t.id].status == "completed"))
            sub_stats.append({
                "id": s.id, "name": s.name, "marks": s.marks, "category": s.category,
                "total": len(s.topics), "completed": st,
                "completion_percent": round(st * 100 / len(s.topics), 1) if s.topics else 0,
            })
        out.append({
            "exam_id": exam.id, "exam_name": exam.name, "category": exam.category, "grade": exam.grade,
            "syllabus_id": syl.id, "syllabus_name": syl.name,
            "total_topics": total, "completed_topics": done, "weak_topics": weak,
            "completion_percent": round(done * 100 / total, 1) if total else 0,
            "subjects": sub_stats,
        })
    return out


def build_roadmap(db: Session, user: User, exam_ids: list[int] = None) -> dict:
    ids = exam_ids if exam_ids is not None else selected_exam_ids(db, user)
    exams = _exams_by_ids(db, ids)
    common_subjects, common_topics = common_subjects_and_topics(db, ids)
    weights = weighted_topics(db, user, ids)
    prog = syllabus_progress(db, user, ids)
    weak = weak_area_map(db, user.id)
    setting = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    daily_hours = (setting.study_hours_per_day if setting else 4.0) or 4.0

    weak_areas = []
    for w in sorted(weak.items(), key=lambda x: -x[1])[:10]:
        tid = int(w[0]) if str(w[0]).isdigit() else None
        t = db.query(Topic).filter(Topic.id == tid).first() if tid else None
        weak_areas.append({"key": w[0], "name": t.name if t else w[0], "weight": round(w[1], 1)})

    priority_topics = [
        {"id": t["id"], "name": t["name"], "subject": t["subject"], "syllabus": t["syllabus"],
         "score": t["score"], "exam_count": t["exam_count"], "priority": t["priority"], "status": t["status"]}
        for t in weights[:15]
    ]
    next_up = [
        {"id": t["id"], "name": t["name"], "subject": t["subject"], "syllabus": t["syllabus"],
         "estimated_minutes": t["estimated_minutes"], "score": t["score"], "exam_count": t["exam_count"]}
        for t in weights[:8]
    ]

    total_topics = sum(p["total_topics"] for p in prog)
    high_priority = sum(1 for t in weights if t["priority"] == 1)
    overlap_count = len(common_topics)
    summary = (
        f"Preparing for {len(exams)} target examination(s) covering {total_topics} syllabus topics. "
        f"{len(common_subjects)} shared subject area(s) and {overlap_count} overlapping topic(s) will be studied once and reused across exams. "
        f"{high_priority} high-priority topic(s) are scheduled first, with {daily_hours:g} study hours/day and weekly reviews plus monthly mock tests."
    )

    weekly_plan = [
        {"week": w, "focus": label, "actions": actions}
        for w, label, actions in [
            (1, "Foundation & High-Weight Common Subjects", "Cover overlapping core subjects first; start daily exam habit."),
            (2, "Core Syllabus Expansion", "Complete priority topics for selected exams; mark revision-needed topics."),
            (3, "Revision & Weak-Area Attack", "Revisit weak topics from daily exams; consolidate remaining subjects."),
            (4, "Full-Length Mocks & Final Polish", "Take model tests, analyze mistakes, and revise high-yield summaries."),
        ]
    ]
    monthly_phases = [
        {"phase": "Phase 1 - Foundations", "days": "1-10", "focus": "Common subjects & high-priority topics"},
        {"phase": "Phase 2 - Core Coverage", "days": "11-20", "focus": "Exam-specific remaining topics & current affairs"},
        {"phase": "Phase 3 - Consolidation", "days": "21-26", "focus": "Weak areas, revision & weekly assessments"},
        {"phase": "Phase 4 - Test & Polish", "days": "27-30", "focus": "Full-length mocks, mistake analysis & final review"},
    ]
    return {
        "selected_exams": [
            {"id": e.id, "name": e.name, "category": e.category, "grade": e.grade,
             "exam_date": e.exam_date, "syllabus_id": e.syllabus_id, "syllabus_name": e.syllabus.name if e.syllabus else None}
            for e in exams
        ],
        "common_subjects": common_subjects,
        "common_topics": common_topics,
        "priority_topics": priority_topics,
        "syllabus_progress": prog,
        "weak_areas": weak_areas,
        "weekly_plan": weekly_plan,
        "monthly_phases": monthly_phases,
        "next_up": next_up,
        "daily_hours": daily_hours,
        "summary": summary,
    }


def _minutes_between(start: str, end: str) -> int:
    try:
        sh, sm = map(int, start.split(":"))
        eh, em = map(int, end.split(":"))
        s, e = sh * 60 + sm, eh * 60 + em
        if e <= s:
            e += 24 * 60
        return e - s
    except Exception:
        return 60


def generate_smart_plan(db: Session, user_id: int, start: date = None, days: int = 30,
                        target_exam: str = "both", target_exam_ids: list[int] = None) -> list[StudyPlanDay]:
    user = db.query(User).filter(User.id == user_id).first()
    start = start or _today()
    days = max(7, min(90, int(days or 30)))
    setting = db.query(UserSetting).filter(UserSetting.user_id == user_id).first()
    if not setting:
        setting = UserSetting(user_id=user_id, daily_schedule=default_schedule(), target_exam_ids=[])
        db.add(setting)
        db.commit()

    if target_exam_ids:
        ids = [int(i) for i in target_exam_ids]
    elif target_exam and target_exam not in ("both", "all", ""):
        exam = db.query(TargetExam).filter(TargetExam.slug == target_exam, TargetExam.is_active == True).first()
        ids = [exam.id] if exam else selected_exam_ids(db, user)
    else:
        ids = selected_exam_ids(db, user)
    if not ids:
        raise ValueError("No active target examinations available. Ask an administrator to add examinations first.")

    weighted = weighted_topics(db, user, ids)
    if not weighted:
        raise ValueError("Selected target examinations have no syllabus topics yet.")

    schedule = setting.daily_schedule or default_schedule()
    study_blocks = [b for b in schedule if b.get("type") in ("study", "revision")]
    exam_blocks = [b for b in schedule if b.get("type") == "exam"]
    review_blocks = [b for b in schedule if b.get("type") == "review"]
    if not study_blocks:
        study_blocks = [b for b in default_schedule() if b.get("type") in ("study", "revision")]
    if not exam_blocks:
        exam_blocks = [{"start": setting.exam_time or "21:00", "label": "AI-Powered Daily Examination", "type": "exam", "end": "22:00"}]

    daily_budget = int(round((setting.study_hours_per_day or 4.0) * 60))
    phase1_end = max(1, round(days * 0.35))
    phase2_end = max(phase1_end + 1, round(days * 0.68))
    phase3_end = max(phase2_end + 1, days - 3)

    db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user_id).delete(synchronize_session=False)
    db.commit()

    pool = list(weighted)
    total_pool = len(pool)
    cursor = 0

    for i in range(days):
        day_num = i + 1
        plan_date = start + timedelta(days=i)
        week = (i // 7) + 1
        is_weekly_review = (day_num % 7 == 0)
        if day_num <= phase1_end:
            phase = "Phase 1 - Foundations"
            phase_focus = "Common subjects & high-priority topics"
        elif day_num <= phase2_end:
            phase = "Phase 2 - Core Coverage"
            phase_focus = "Exam-specific topics & current affairs"
        elif day_num <= phase3_end:
            phase = "Phase 3 - Consolidation"
            phase_focus = "Weak areas, revision & assessments"
        else:
            phase = "Phase 4 - Test & Polish"
            phase_focus = "Full-length mocks & final review"

        day_topics: list[dict] = []
        if is_weekly_review:
            # pull from recently covered topics for spaced repetition
            start_idx = max(0, cursor - min(cursor, total_pool))
            recent = pool[start_idx:max(start_idx + 1, cursor)]
            day_topics = [
                {"id": t["id"], "name": t["name"], "subject": t["subject"], "syllabus": t["syllabus"],
                 "exam_count": t["exam_count"], "priority": t["priority"], "estimated_minutes": t["estimated_minutes"]}
                for t in recent[:min(6, len(recent))]
            ]
            title = f"Day {day_num}: Weekly Review & Assessment"
            focus = f"Week {week} Review"
        elif day_num > phase3_end or (day_num > phase2_end and day_num % 3 == 0):
            title = f"Day {day_num}: Full Model Test & Analysis"
            focus = "Model Test & Revision"
        else:
            title = f"Day {day_num}: {phase_focus}"
            focus = " • ".join(e.name for e in _exams_by_ids(db, ids)[:2]) + (f" +{len(ids)-2} more" if len(ids) > 2 else "")
            day_budget = daily_budget
            while day_budget > 10 and cursor < total_pool:
                t = pool[cursor]
                mins = min(t["estimated_minutes"], max(20, day_budget))
                day_topics.append({
                    "id": t["id"], "name": t["name"], "subject": t["subject"], "syllabus": t["syllabus"],
                    "exam_count": t["exam_count"], "priority": t["priority"], "estimated_minutes": mins,
                })
                day_budget -= mins
                cursor += 1
            if not day_topics:
                day_topics = [{
                    "id": pool[0]["id"], "name": pool[0]["name"], "subject": pool[0]["subject"],
                    "syllabus": pool[0]["syllabus"], "exam_count": pool[0]["exam_count"],
                    "priority": pool[0]["priority"], "estimated_minutes": 45,
                }]

        notes = json.dumps({
            "phase": phase, "week": week, "shared": is_weekly_review,
            "target_exam_ids": ids, "topics": day_topics,
        })
        pd = StudyPlanDay(user_id=user_id, day_number=day_num, plan_date=plan_date,
                          title=title, focus=focus, status="pending", notes=notes)
        db.add(pd)
        db.commit()
        db.refresh(pd)

        order = 0
        if is_weekly_review or day_num > phase3_end:
            blocks = [
                ("Weekly Weak-Topic Revision" if is_weekly_review else "Revision - Weak Topics", "revision", "17:45", "19:15"),
                ("Formula, Notes & Current Affairs", "revision", "19:45", "20:45"),
                (f"Weekly Assessment / Full-Length Model Test {week}", "exam", setting.exam_time or "21:00", "22:00"),
                ("Model Test Review & Mistake Analysis", "review", "22:00", "22:30"),
                ("Next-Week Planning", "revision", "23:30", "00:00"),
            ]
            for label, stype, st, et in blocks:
                db.add(StudySession(plan_day_id=pd.id, user_id=user_id, title=label, session_type=stype,
                                    start_time=st, end_time=et, planned_minutes=_minutes_between(st, et),
                                    status="pending", order=order))
                order += 1
        else:
            per_block = max(1, len(day_topics))
            chunk_size = max(1, (per_block + len(study_blocks) - 1) // len(study_blocks))
            for bi, block in enumerate(study_blocks):
                assigned = day_topics[bi * chunk_size:(bi + 1) * chunk_size] or day_topics[-1:]
                names = "; ".join(t["name"] for t in assigned)
                label = f"{block.get('label', 'Study Session')}: {names[:230]}"
                db.add(StudySession(plan_day_id=pd.id, user_id=user_id,
                                    topic_id=assigned[0]["id"] if assigned and assigned[0].get("id") else None,
                                    title=label[:255],
                                    session_type="study" if block.get("type") == "study" else "revision",
                                    start_time=block.get("start", "17:45"), end_time=block.get("end", "19:15"),
                                    planned_minutes=_minutes_between(block.get("start", "17:45"), block.get("end", "19:15")),
                                    status="pending", order=order))
                order += 1
            eb = exam_blocks[0]
            db.add(StudySession(plan_day_id=pd.id, user_id=user_id, title=eb.get("label", "AI-Powered Daily Examination"),
                                session_type="exam", start_time=eb.get("start", "21:00"),
                                end_time=eb.get("end", "22:00"),
                                planned_minutes=setting.exam_duration_minutes or _minutes_between(eb.get("start", "21:00"), eb.get("end", "22:00")),
                                status="pending", order=order))
            order += 1
            for rb in review_blocks or [{"label": "Result review and mistake analysis", "start": "22:00", "end": "22:30"}]:
                db.add(StudySession(plan_day_id=pd.id, user_id=user_id, title=rb.get("label", "Result Review"),
                                    session_type="review", start_time=rb.get("start", "22:00"), end_time=rb.get("end", "22:30"),
                                    planned_minutes=_minutes_between(rb.get("start", "22:00"), rb.get("end", "22:30")),
                                    status="pending", order=order))
                order += 1
        db.commit()

    return db.query(StudyPlanDay).filter(StudyPlanDay.user_id == user_id).order_by(StudyPlanDay.day_number).all()
