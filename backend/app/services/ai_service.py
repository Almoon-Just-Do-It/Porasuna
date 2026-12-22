import json
import asyncio
import time
import httpx
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.models import StudyMaterial, Topic, Subject, Syllabus, ExamResult, ExamAnswer, ExamQuestion


def _provider_ready() -> bool:
    provider = (settings.AI_PROVIDER or "none").lower().strip()
    key = (settings.AI_API_KEY or "").strip()
    if not key:
        return False
    if provider in ("openai", "anthropic"):
        return True
    # auto-detect when key is present but provider wasn't set
    if provider in ("none", "", "auto"):
        return True
    return False


def _resolved_provider() -> str:
    provider = (settings.AI_PROVIDER or "none").lower().strip()
    key = (settings.AI_API_KEY or "").strip()
    if provider in ("openai", "anthropic"):
        return provider
    # heuristic auto-detect
    if key.startswith("sk-ant-"):
        return "anthropic"
    return "openai"


async def chat(db: Session, user_id: int, message: str, context: str = None) -> dict:
    # gather source context from uploaded materials and syllabus
    mats = db.query(StudyMaterial).filter(StudyMaterial.user_id == user_id).order_by(StudyMaterial.uploaded_at.desc()).limit(3).all()
    source_snippets = []
    for m in mats:
        if m.extracted_text:
            source_snippets.append(f"[Source: {m.title}]\n{m.extracted_text[:3000]}")
    # also include relevant syllabus topic names
    topics = db.query(Topic).join(Subject).join(Syllabus).limit(60).all()
    syllabus_ctx = "\n".join([f"- {t.subject.syllabus.name} > {t.subject.name} > {t.name}" for t in topics[:60]])
    system = (
        "You are a helpful study assistant for Bangladesh Bank ICT and BCS exam preparation. "
        "Prioritize the user's uploaded study materials when answering. "
        "If information is not in the provided sources, clearly say so and label it as general guidance. "
        "Be concise, accurate, and exam-oriented. You may answer in Bangla or English based on the user's message."
    )
    source_block = "\n\n".join(source_snippets) if source_snippets else "(No uploaded material text available.)"
    user_prompt = f"User question: {message}\n\nSyllabus topics (reference):\n{syllabus_ctx[:3000]}\n\nStudy material excerpts:\n{source_block[:6000]}"
    if context:
        user_prompt += f"\n\nExtra context:\n{context[:2000]}"

    if not _provider_ready():
        return {"reply": _fallback_reply(message, syllabus_ctx, source_snippets, reason="not_configured"), "source_based": bool(source_snippets)}

    try:
        provider = _resolved_provider()
        if provider == "openai":
            reply = await _openai_chat(system, user_prompt)
        else:
            reply = await _anthropic_chat(system, user_prompt)
        return {"reply": reply, "source_based": bool(source_snippets)}
    except httpx.HTTPStatusError as e:
        status = e.response.status_code if e.response is not None else None
        reason = "rate_limited" if status == 429 else ("auth" if status in (401, 403) else "error")
        return {"reply": _fallback_reply(message, syllabus_ctx, source_snippets, reason=reason), "source_based": bool(source_snippets)}
    except Exception:
        return {"reply": _fallback_reply(message, syllabus_ctx, source_snippets, reason="error"), "source_based": bool(source_snippets)}


async def _openai_chat(system: str, prompt: str) -> str:
    base = settings.AI_BASE_URL or "https://api.openai.com/v1"
    url = base.rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {settings.AI_API_KEY}", "Content-Type": "application/json"}
    payload = {"model": settings.AI_MODEL, "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}], "temperature": 0.3}
    last_err = None
    async with httpx.AsyncClient(timeout=60) as client:
        for attempt in range(3):
            r = await client.post(url, headers=headers, json=payload)
            if r.status_code == 429 and attempt < 2:
                ra = r.headers.get("retry-after")
                delay = float(ra) if ra and ra.isdigit() else (1.5 * (attempt + 1))
                await asyncio.sleep(min(delay, 5))
                continue
            try:
                r.raise_for_status()
            except httpx.HTTPStatusError as e:
                last_err = e
                # don't retry non-429 here
                if r.status_code != 429 or attempt == 2:
                    raise
            data = r.json()
            return data["choices"][0]["message"]["content"]
    if last_err:
        raise last_err
    raise RuntimeError("OpenAI request failed")


async def _anthropic_chat(system: str, prompt: str) -> str:
    url = "https://api.anthropic.com/v1/messages"
    headers = {"x-api-key": settings.AI_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"}
    payload = {"model": settings.AI_MODEL or "claude-3-5-sonnet-latest", "max_tokens": 1024, "system": system, "messages": [{"role": "user", "content": prompt}]}
    async with httpx.AsyncClient(timeout=60) as client:
        for attempt in range(3):
            r = await client.post(url, headers=headers, json=payload)
            if r.status_code == 429 and attempt < 2:
                ra = r.headers.get("retry-after")
                delay = float(ra) if ra and ra.isdigit() else (1.5 * (attempt + 1))
                await asyncio.sleep(min(delay, 5))
                continue
            r.raise_for_status()
            data = r.json()
            return "".join([b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"])
    raise RuntimeError("Anthropic request failed")


def _fallback_reply(message: str, syllabus_ctx: str, source_snippets: list, reason: str = "not_configured") -> str:
    msg = message.lower()
    lines = []
    if reason == "rate_limited":
        lines.append("AI provider is busy/rate-limited right now (429). Showing a local syllabus/material-based answer instead.")
        lines.append("Tip: wait a minute and try again, or check your OpenAI plan/quota/billing.")
    elif reason == "auth":
        lines.append("AI provider authentication failed. Check AI_API_KEY/AI_PROVIDER in backend/.env. Showing a local answer instead.")
    elif reason == "error":
        lines.append("AI provider is temporarily unavailable. Showing a local syllabus/material-based answer instead.")
    else:
        lines.append("AI provider is not configured (set AI_PROVIDER and AI_API_KEY in backend/.env). Here's a source-based/local response:")

    # find matching topics
    matches = []
    for line in syllabus_ctx.splitlines():
        name = line.lower()
        words = [w for w in msg.replace("?", " ").replace(".", " ").replace(",", " ").split() if len(w) > 3]
        if words and any(w in name for w in words):
            matches.append(line.strip("- "))
    if matches:
        lines.append("\nRelevant syllabus topics found:")
        for m in matches[:8]:
            lines.append(f"- {m}")

    if source_snippets:
        lines.append("\nFrom your uploaded materials (quick local match):")
        words = [w for w in msg.replace("?", " ").replace(".", " ").replace(",", " ").split() if len(w) > 3]
        shown = 0
        for snip in source_snippets:
            lower = snip.lower()
            if not words or any(w in lower for w in words):
                # show a short excerpt
                excerpt = snip.split("\n", 1)[-1][:500].strip()
                if excerpt:
                    lines.append(f"- {excerpt}...")
                    shown += 1
            if shown >= 2:
                break
        if shown == 0:
            lines.append("- Material found, but no exact keyword match. Try asking with the topic name as written in the syllabus.")
    else:
        lines.append("\nNo uploaded study materials found. Upload your PDFs in Study Materials for better source-based answers.")

    lines.append("\nTip: Ask for a specific topic (e.g., 'Explain database normalization' or 'TCP vs UDP').")
    return "\n".join(lines)


def generate_recommendations_from_results(results: list) -> list:
    # local analytics-based recommendations (no LLM needed)
    recs = []
    if not results:
        return ["Complete a study session and take your first daily exam to get personalized recommendations."]
    latest = results[0]
    if latest.accuracy < 60:
        recs.append(f"Latest accuracy is {latest.accuracy}%. Focus on revising weak topics before taking the next model test.")
    elif latest.accuracy >= 80:
        recs.append(f"Great work - {latest.accuracy}% accuracy on the latest exam. Maintain momentum and increase difficulty.")
    weak = latest.weak_topics or []
    if weak:
        names = ", ".join([w.get("name", "Topic") for w in weak[:3]])
        recs.append(f"Revise weak topics: {names}.")
    # trend
    if len(results) >= 2:
        diff = results[0].obtained_marks - results[1].obtained_marks
        if diff > 0:
            recs.append(f"Improvement detected (+{diff:.1f} marks vs previous exam). Keep the same routine.")
        elif diff < 0:
            recs.append(f"Score dropped ({diff:.1f} marks vs previous exam). Review mistakes from the last exam.")
    return recs[:5]


def generate_exam_questions_sync(db: Session, user_id: int, topic_names: list[str], exam_category: str, total: int = 12) -> list[dict]:
    """Generate exam questions using configured AI provider. Returns [] on failure/unconfigured."""
    if not _provider_ready():
        return []
    topics = ", ".join(topic_names[:10]) if topic_names else "general ICT and BCS syllabus"
    source_snippets = []
    mats = db.query(StudyMaterial).filter(StudyMaterial.user_id == user_id).order_by(StudyMaterial.uploaded_at.desc()).limit(2).all()
    for m in mats:
        if m.extracted_text:
            source_snippets.append(f"[{m.title}] {m.extracted_text[:1200]}")
    source_block = "\n".join(source_snippets) if source_snippets else "No uploaded material excerpts."
    system = (
        "You generate exam questions for Bangladesh Bank ICT and BCS preparation. "
        "Return ONLY valid JSON (no markdown). Output must be an array of question objects."
    )
    prompt = f"""
Create {total} exam questions as JSON array.
Exam category: {exam_category}
Focus topics: {topics}
Use these study-material excerpts when relevant:
{source_block}

Rules:
- Mix: mostly MCQ (4 options) plus 2 short questions.
- Each item must have keys: question_type ("mcq" or "short"), difficulty ("easy"|"medium"|"hard"), question_text, options (array, 4 items for mcq else []), correct_answer (for mcq use "A"/"B"/"C"/"D"; for short give model answer text), explanation, marks (1 for mcq, 5 for short), subject_name.
- Make questions clear, exam-oriented, and based on the focus topics.
- Return JSON array only.
""".strip()
    try:
        provider = _resolved_provider()
        if provider == "openai":
            raw = _openai_chat_sync(system, prompt)
        else:
            raw = _anthropic_chat_sync(system, prompt)
        return _parse_questions_json(raw)
    except Exception:
        return []


def _parse_questions_json(raw: str) -> list[dict]:
    text = (raw or "").strip()
    if not text:
        return []
    # strip code fences
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    # locate array
    start = text.find("[")
    end = text.rfind("]")
    if start != -1 and end != -1 and end > start:
        text = text[start:end+1]
    data = json.loads(text)
    if not isinstance(data, list):
        return []
    out = []
    for item in data:
        if not isinstance(item, dict):
            continue
        qtype = str(item.get("question_type", "mcq")).lower()
        if qtype not in ("mcq", "short", "descriptive", "technical"):
            qtype = "mcq"
        options = item.get("options") or []
        if qtype == "mcq":
            options = [str(o) for o in options][:4]
            while len(options) < 4:
                options.append(f"Option {len(options)+1}")
        else:
            options = []
        ans = str(item.get("correct_answer", "")).strip()
        if qtype == "mcq":
            ans = ans.upper()[:1] if ans else "A"
            if ans not in "ABCD":
                ans = "A"
        out.append({
            "question_type": qtype,
            "difficulty": str(item.get("difficulty", "medium")).lower(),
            "question_text": str(item.get("question_text", "")).strip(),
            "options": options,
            "correct_answer": ans,
            "explanation": str(item.get("explanation", "")).strip(),
            "marks": float(item.get("marks", 1 if qtype == "mcq" else 5)),
            "subject_name": str(item.get("subject_name", "General")).strip() or "General",
        })
    return [q for q in out if q["question_text"]]


def _openai_chat_sync(system: str, prompt: str) -> str:
    base = settings.AI_BASE_URL or "https://api.openai.com/v1"
    url = base.rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {settings.AI_API_KEY}", "Content-Type": "application/json"}
    payload = {"model": settings.AI_MODEL, "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}], "temperature": 0.4}
    with httpx.Client(timeout=60) as client:
        for attempt in range(3):
            r = client.post(url, headers=headers, json=payload)
            if r.status_code == 429 and attempt < 2:
                ra = r.headers.get("retry-after")
                delay = float(ra) if ra and ra.isdigit() else (1.5 * (attempt + 1))
                time.sleep(min(delay, 5))
                continue
            r.raise_for_status()
            data = r.json()
            return data["choices"][0]["message"]["content"]
    raise RuntimeError("OpenAI request failed")


def _anthropic_chat_sync(system: str, prompt: str) -> str:
    url = "https://api.anthropic.com/v1/messages"
    headers = {"x-api-key": settings.AI_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"}
    payload = {"model": settings.AI_MODEL or "claude-3-5-sonnet-latest", "max_tokens": 1500, "system": system, "messages": [{"role": "user", "content": prompt}]}
    with httpx.Client(timeout=60) as client:
        for attempt in range(3):
            r = client.post(url, headers=headers, json=payload)
            if r.status_code == 429 and attempt < 2:
                ra = r.headers.get("retry-after")
                delay = float(ra) if ra and ra.isdigit() else (1.5 * (attempt + 1))
                time.sleep(min(delay, 5))
                continue
            r.raise_for_status()
            data = r.json()
            return "".join([b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"])
    raise RuntimeError("Anthropic request failed")
