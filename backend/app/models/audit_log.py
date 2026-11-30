from datetime import datetime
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
    user_id: str
    user_role: str
    action: Optional[str] = None
    tool_name: str
    resource_id: Optional[str] = None
    decision: AuditDecision
    reason: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "audit_logs"
        indexes = ["user_id", "tool_name", "timestamp", "decision"]
