from datetime import datetime, timezone
from enum import Enum
from typing import Optional
from beanie import Document
from pydantic import Field


class AuditDecision(str, Enum):
    ALLOWED = "ALLOWED"
    DENIED = "DENIED"
    FLAGGED = "FLAGGED"
    REQUIRE_APPROVAL = "REQUIRE_APPROVAL"


class AuditLog(Document):
    seq: Optional[int] = None
    prev_hash: Optional[str] = None
    entry_hash: Optional[str] = None
    user_id: str
    user_role: str
    action: Optional[str] = None
    tool_name: str
    resource_id: Optional[str] = None
    decision: AuditDecision
    reason: Optional[str] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc).replace(tzinfo=None))

    class Settings:
        name = "audit_logs"
        indexes = ["user_id", "tool_name", "timestamp", "decision", "seq"]
