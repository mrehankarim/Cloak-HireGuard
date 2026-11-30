from datetime import datetime
from enum import Enum
from typing import Optional
from beanie import Document
from pydantic import Field


class SupportStatus(str, Enum):
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"


class SupportRequest(Document):
    employee_id: str
    category: str
    description: str
    status: SupportStatus = SupportStatus.OPEN
    hr_response: Optional[str] = None
    responded_by: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: Optional[datetime] = None

    class Settings:
        name = "support_requests"
        indexes = ["employee_id", "status"]
