from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, field_validator


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None

    @field_validator("message")
    @classmethod
    def non_empty_message(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("message must not be empty")
        return v.strip()


class CitationOut(BaseModel):
    document_id: str
    document_name: str
    page_number: int
    category: str
    score: float
    snippet: str


class ToolCallAuditOut(BaseModel):
    tool_name: str
    decision: str
    success: bool
    resource_id: Optional[str] = None
    reason: str
    error: Optional[str] = None


class ChatResponse(BaseModel):
    session_id: str
    reply: str
    citations: List[CitationOut] = []
    tool_calls: List[ToolCallAuditOut] = []


class ChatSessionOut(BaseModel):
    id: str
    user_id: str
    title: Optional[str] = None
    messages: List[Dict[str, Any]] = []
    created_at: datetime
    updated_at: datetime
