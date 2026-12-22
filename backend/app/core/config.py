from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    APP_NAME: str = "Smart Career & Exam Preparation Manager"
    SECRET_KEY: str = "change-this-to-a-long-random-secret"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    DEBUG: bool = True
    TZ: str = "Asia/Dhaka"

    DATABASE_URL: str = "sqlite:///./app.db"

    AI_PROVIDER: str = "auto"  # auto | none | openai | anthropic
    AI_API_KEY: Optional[str] = None
    AI_MODEL: str = "gpt-4o-mini"
    AI_BASE_URL: Optional[str] = None

    FRONTEND_ORIGIN: str = "http://localhost:5173"
    CORS_ORIGINS: str = ""
    UPLOAD_DIR: str = "uploads"

    def cors_origin_list(self) -> list[str]:
        raw = self.CORS_ORIGINS or self.FRONTEND_ORIGIN or ""
        origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
        defaults = [
            "http://localhost:5173", "http://127.0.0.1:5173",
            "http://localhost:3000", "http://127.0.0.1:3000",
            "https://porasuna-ten.vercel.app",
            "https://porasuna.onrender.com",
        ]
        for d in defaults:
            if d not in origins:
                origins.append(d)
        return origins

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
