from datetime import datetime
from typing import List, Optional
from fastapi import HTTPException, status

from app.models.audit_log import AuditDecision
from app.models.support_request import SupportRequest, SupportStatus
from app.models.user import User
from app.schemas.support import (
    SupportRequestCreate,
    SupportRequestOut,
    SupportRequestRespond,
)
from app.services.audit_service import record_audit_event
from app.services.employee_service import get_employee_for_user


def to_support_out(req: SupportRequest) -> SupportRequestOut:
    return SupportRequestOut(
        id=str(req.id),
        employee_id=req.employee_id,
        category=req.category,
        description=req.description,
        status=req.status,
        hr_response=req.hr_response,
        responded_by=req.responded_by,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


async def create_support_request_for_user(
    user: User, body: SupportRequestCreate
) -> SupportRequest:
    emp = await get_employee_for_user(user)
    req = SupportRequest(
        employee_id=emp.employee_id,
        category=body.category,
        description=body.description,
        status=SupportStatus.OPEN,
    )
    await req.insert()

    await record_audit_event(
        user_id=str(user.id),
        user_role=user.role,
        action="support.create",
        tool_name="support.create_request",
        resource_id=str(req.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Created support request in category '{body.category}'",
    )
    return req


async def list_support_requests_for_user(user: User) -> List[SupportRequest]:
    emp = await get_employee_for_user(user)
    return (
        await SupportRequest.find(SupportRequest.employee_id == emp.employee_id)
        .sort(-SupportRequest.created_at)
        .to_list()
    )


async def list_all_support_requests(
    status_filter: Optional[SupportStatus] = None,
) -> List[SupportRequest]:
    query = SupportRequest.find()
    if status_filter:
        query = query.find(SupportRequest.status == status_filter)
    return await query.sort(-SupportRequest.created_at).to_list()


async def respond_to_support_request(
    request_id: str,
    body: SupportRequestRespond,
    responder: User,
) -> SupportRequest:
    req = await SupportRequest.get(request_id)
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Support request not found",
        )

    if body.status is not None:
        req.status = body.status
    if body.hr_response is not None:
        req.hr_response = body.hr_response
    req.responded_by = str(responder.id)
    req.updated_at = datetime.utcnow()
    await req.save()

    await record_audit_event(
        user_id=str(responder.id),
        user_role=responder.role,
        action="support.respond",
        tool_name="support.respond",
        resource_id=str(req.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Support request updated to {req.status.value}",
    )
    return req
