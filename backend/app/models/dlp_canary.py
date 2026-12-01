from datetime import datetime, timezone
from typing import List, Optional

from beanie import Document
from pydantic import Field

from app.models.user import UserRole


class DlpCanaryToken(Document):
    label: str
    token_value: str
    allowed_roles: List[UserRole] = Field(default_factory=list)
    is_active: bool = True
    trigger_count: int = 0
    last_triggered_at: Optional[datetime] = None
    created_by: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "dlp_canaries"
        indexes = ["token_value", "is_active"]
