from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, model_validator

from app.models.leave_request import LeaveStatus, LeaveType


class LeaveRequestCreate(BaseModel):
    leave_type: LeaveType
    start_date: date
    end_date: date
    reason: str

    @model_validator(mode="after")
    def validate_dates(self) -> "LeaveRequestCreate":
        if self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date")
        if not self.reason.strip():
            raise ValueError("reason must not be empty")
        return self


class LeaveReviewRequest(BaseModel):
    comment: Optional[str] = None


class LeaveBalanceOut(BaseModel):
    employee_id: str
    annual_leave_balance: float
    sick_leave_balance: float


class LeaveRequestOut(BaseModel):
    id: str
    employee_id: str
    leave_type: LeaveType
    start_date: date
    end_date: date
    days: float
    reason: str
    status: LeaveStatus
    reviewed_by: Optional[str] = None
    review_comment: Optional[str] = None
    created_at: datetime
    updated_at: datetime
