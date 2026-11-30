from datetime import datetime
from typing import Optional
from pydantic import BaseModel, field_validator

from app.models.support_request import SupportStatus


class SupportRequestCreate(BaseModel):
    category: str
    description: str

    @field_validator("category", "description")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Field must not be empty")
        return v.strip()


class SupportRequestRespond(BaseModel):
    status: Optional[SupportStatus] = None
    hr_response: Optional[str] = None


class SupportRequestOut(BaseModel):
    id: str
    employee_id: str
    category: str
    description: str
    status: SupportStatus
    hr_response: Optional[str] = None
    responded_by: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
