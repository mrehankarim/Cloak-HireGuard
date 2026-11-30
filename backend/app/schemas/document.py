from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel

from app.models.document import ProcessingStatus
from app.models.user import UserRole


class DocumentOut(BaseModel):
    id: str
    filename: str
    title: str
    category: str
    allowed_roles: List[UserRole]
    uploaded_by: str
    uploaded_at: datetime
    processing_status: ProcessingStatus
    is_active: bool
    chunk_count: int = 0
    error_message: Optional[str] = None
