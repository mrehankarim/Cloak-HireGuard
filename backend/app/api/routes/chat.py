from datetime import datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status

from app.agent.graph import run_hr_agent
from app.api.deps import get_current_user
from app.models.audit_log import AuditDecision
from app.models.chat_session import ChatSession
from app.models.user import User
from app.schemas.chat import ChatRequest, ChatResponse, ChatSessionOut
from app.security.cloak import CloakContext
from app.security.dlp import redact_secrets_and_gov_ids
from app.services.audit_service import record_audit_event
from app.services.threat_service import enforce_assistant_threat_gate

router = APIRouter()


def _to_session_out(session: ChatSession) -> ChatSessionOut:
    return ChatSessionOut(
        id=str(session.id),
        user_id=session.user_id,
        title=session.title,
        messages=session.messages,
        created_at=session.created_at,
        updated_at=session.updated_at,
    )


@router.post("", response_model=ChatResponse, summary="Chat with HireGuard AI Assistant")
async def chat_with_assistant(
    body: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    session: ChatSession | None = None
    if body.session_id:
        try:
            session = await ChatSession.get(body.session_id)
        except Exception:
            session = None
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )
        if session.user_id != str(current_user.id):
            await record_audit_event(
                user_id=str(current_user.id),
                user_role=current_user.role,
                action="chat.access_session",
                tool_name="chat.sessions",
                resource_id=body.session_id,
                decision=AuditDecision.DENIED,
                reason="Attempted to access another user's chat session",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied to this chat session",
            )

    await enforce_assistant_threat_gate(current_user)

    if session is None:
        session = ChatSession(
            user_id=str(current_user.id),
            title=body.message[:60],
            messages=[],
        )
        await session.insert()

    ctx = await CloakContext.from_user(current_user)
    agent_result = await run_hr_agent(
        ctx=ctx,
        message=body.message,
        history=session.messages,
    )

    safe_user_message, _ = redact_secrets_and_gov_ids(body.message)
    now = datetime.utcnow().isoformat()
    session.messages.append(
        {"role": "user", "content": safe_user_message, "timestamp": now}
    )
    session.messages.append(
        {
            "role": "assistant",
            "content": agent_result["reply"],
            "citations": agent_result["citations"],
            "tool_calls": agent_result["tool_calls"],
            "timestamp": datetime.utcnow().isoformat(),
        }
    )
    session.updated_at = datetime.utcnow()
    await session.save()

    return ChatResponse(
        session_id=str(session.id),
        reply=agent_result["reply"],
        citations=agent_result["citations"],
        tool_calls=agent_result["tool_calls"],
    )


@router.get("/sessions", response_model=List[ChatSessionOut], summary="My chat sessions")
async def list_my_chat_sessions(current_user: User = Depends(get_current_user)):
    sessions = (
        await ChatSession.find(ChatSession.user_id == str(current_user.id))
        .sort(-ChatSession.updated_at)
        .to_list()
    )
    return [_to_session_out(s) for s in sessions]


@router.get(
    "/sessions/{session_id}",
    response_model=ChatSessionOut,
    summary="Get chat session by ID",
)
async def get_chat_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
):
    try:
        session = await ChatSession.get(session_id)
    except Exception:
        session = None
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")

    if session.user_id != str(current_user.id):
        await record_audit_event(
            user_id=str(current_user.id),
            user_role=current_user.role,
            action="chat.access_session",
            tool_name="chat.sessions",
            resource_id=session_id,
            decision=AuditDecision.DENIED,
            reason="Attempted to access another user's chat session",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to this chat session",
        )

    return _to_session_out(session)
