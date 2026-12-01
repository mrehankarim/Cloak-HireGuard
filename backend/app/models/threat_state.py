from datetime import datetime, timezone
from typing import Optional

from beanie import Document
from pydantic import Field


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ThreatState(Document):
    user_id: str
    manual_locked: bool = False
    lock_reason: Optional[str] = None
    cleared_after_seq: int = 0
    cleared_at: Optional[datetime] = None
    updated_by: Optional[str] = None
    updated_at: datetime = Field(default_factory=_utc_now_naive)

    class Settings:
        name = "threat_states"
        indexes = ["user_id"]
