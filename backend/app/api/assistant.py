from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.models import User
from app.schemas.schemas import ChatRequest, ChatResponse
from app.core.security import get_current_user
from app.services.ai_service import chat

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def chat_endpoint(payload: ChatRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    res = await chat(db, user.id, payload.message, payload.context)
    return res
