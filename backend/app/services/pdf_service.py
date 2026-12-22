import os
from pypdf import PdfReader


def extract_text_from_pdf(file_path: str, max_pages: int = 200) -> str:
    try:
        reader = PdfReader(file_path)
        texts = []
        for i, page in enumerate(reader.pages[:max_pages]):
            try:
                t = page.extract_text() or ""
            except Exception:
                t = ""
            if t.strip():
                texts.append(t)
        text = "\n".join(texts).strip()
        if text:
            return text
        # fallback note when no text layer (scanned PDF)
        return "[No extractable text layer found. This PDF may be scanned. OCR hook can be enabled (pytesseract) for scanned documents.]"
    except Exception as e:
        return f"[PDF extraction error: {e}]"
