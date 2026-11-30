from datetime import datetime
from enum import Enum
from typing import List, Optional
from beanie import Document as BeanieDocument
from pydantic import Field

from app.models.user import UserRole


class ProcessingStatus(str, Enum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class Document(BeanieDocument):
    filename: str
    title: str
    category: str
    allowed_roles: List[UserRole] = [UserRole.EMPLOYEE, UserRole.HR, UserRole.ADMIN]
    uploaded_by: str
    uploaded_at: datetime = Field(default_factory=datetime.utcnow)
    processing_status: ProcessingStatus = ProcessingStatus.PENDING
    is_active: bool = True
    file_path: Optional[str] = None
    chunk_count: int = 0
    error_message: Optional[str] = None

    class Settings:
        name = "documents"
        indexes = ["category", "uploaded_by", "is_active"]
