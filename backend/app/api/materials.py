import os
from uuid import uuid4
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User, StudyMaterial
from app.core.security import get_current_user
from app.core.config import settings
from app.services.pdf_service import extract_text_from_pdf

router = APIRouter()


@router.get("")
def list_materials(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    items = db.query(StudyMaterial).filter(StudyMaterial.user_id == user.id).order_by(StudyMaterial.uploaded_at.desc()).all()
    return [{"id": m.id, "title": m.title, "filename": m.filename, "material_type": m.material_type, "syllabus_id": m.syllabus_id, "uploaded_at": m.uploaded_at, "has_text": bool(m.extracted_text and not m.extracted_text.startswith("["))} for m in items]


@router.post("/upload")
async def upload_material(title: str = Form(...), material_type: str = Form("pdf"), syllabus_id: int = Form(None), file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in [".pdf", ".txt", ".md"]:
        raise HTTPException(status_code=400, detail="Only PDF/TXT/MD files are supported")
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    safe_name = f"{uuid4().hex}{ext}"
    path = os.path.join(settings.UPLOAD_DIR, safe_name)
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 50MB)")
    with open(path, "wb") as f:
        f.write(content)

    extracted = ""
    if ext == ".pdf":
        extracted = extract_text_from_pdf(path)
    else:
        try:
            extracted = content.decode("utf-8", errors="ignore")
        except Exception:
            extracted = ""

    m = StudyMaterial(user_id=user.id, title=title, filename=file.filename or safe_name, file_path=path,
                      material_type=material_type, syllabus_id=syllabus_id, extracted_text=extracted)
    db.add(m)
    db.commit()
    db.refresh(m)
    return {"id": m.id, "title": m.title, "filename": m.filename, "extracted_chars": len(extracted), "message": "Uploaded and processed."}


@router.get("/{material_id}")
def get_material(material_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    m = db.query(StudyMaterial).filter(StudyMaterial.id == material_id, StudyMaterial.user_id == user.id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Not found")
    return {"id": m.id, "title": m.title, "filename": m.filename, "material_type": m.material_type, "syllabus_id": m.syllabus_id, "uploaded_at": m.uploaded_at, "extracted_text": (m.extracted_text or "")[:20000]}


@router.delete("/{material_id}")
def delete_material(material_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    m = db.query(StudyMaterial).filter(StudyMaterial.id == material_id, StudyMaterial.user_id == user.id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Not found")
    try:
        if os.path.exists(m.file_path):
            os.remove(m.file_path)
    except Exception:
        pass
    db.delete(m)
    db.commit()
    return {"ok": True}
