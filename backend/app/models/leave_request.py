from datetime import date, datetime
from enum import Enum
from typing import Optional
from beanie import Document
from pydantic import Field


class LeaveType(str, Enum):
    ANNUAL = "ANNUAL"
    SICK = "SICK"


class LeaveStatus(str, Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class LeaveRequest(Document):
    employee_id: str
    leave_type: LeaveType
    start_date: date
    end_date: date
    days: Optional[float] = None
    reason: str
    status: LeaveStatus = LeaveStatus.PENDING
    reviewed_by: Optional[str] = None
    review_comment: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "leave_requests"
        indexes = ["employee_id", "status"]
