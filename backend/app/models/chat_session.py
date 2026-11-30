from datetime import datetime
from typing import Any, Dict, List, Optional
from beanie import Document
from pydantic import Field


class ChatSession(Document):
    user_id: str
    title: Optional[str] = None
    messages: List[Dict[str, Any]] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "chat_sessions"
        indexes = ["user_id"]
