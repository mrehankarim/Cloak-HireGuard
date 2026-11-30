from typing import List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status

from app.api.deps import get_current_user, require_hr
from app.models.audit_log import AuditDecision
from app.models.leave_request import LeaveRequest, LeaveStatus
from app.models.user import User, UserRole
from app.schemas.leave import (
    LeaveBalanceOut,
    LeaveRequestCreate,
    LeaveRequestOut,
    LeaveReviewRequest,
)
from app.services.audit_service import record_audit_event
from app.services.employee_service import get_employee_for_user
from app.services.leave_service import (
    approve_leave_request,
    get_leave_balance_for_user,
    get_leave_history_for_user,
    list_all_leave_requests,
    reject_leave_request,
    submit_leave_request_for_user,
    to_leave_out,
)

router = APIRouter()
hr_router = APIRouter()


@router.get("/balance", response_model=LeaveBalanceOut, summary="My leave balances")
async def get_my_leave_balance(current_user: User = Depends(get_current_user)):
    return await get_leave_balance_for_user(current_user)


@router.post(
    "/requests",
    response_model=LeaveRequestOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit leave request",
)
async def create_leave_request(
    body: LeaveRequestCreate,
    current_user: User = Depends(get_current_user),
):
    req = await submit_leave_request_for_user(current_user, body)
    return to_leave_out(req)


@router.get("/requests", response_model=List[LeaveRequestOut], summary="My leave requests")
async def get_my_leave_requests(current_user: User = Depends(get_current_user)):
    requests = await get_leave_history_for_user(current_user)
    return [to_leave_out(r) for r in requests]


@router.get(
    "/requests/{request_id}",
    response_model=LeaveRequestOut,
    summary="Get leave request by ID",
)
async def get_leave_request(
    request_id: str,
    current_user: User = Depends(get_current_user),
):
    try:
        req = await LeaveRequest.get(request_id)
    except Exception:
        req = None
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found")

    if current_user.role == UserRole.EMPLOYEE:
        emp = await get_employee_for_user(current_user)
        if req.employee_id != emp.employee_id:
            await record_audit_event(
                user_id=str(current_user.id),
                user_role=current_user.role,
                action="leave.read",
                tool_name="leave.get_request",
                resource_id=request_id,
                decision=AuditDecision.DENIED,
                reason="Attempted unauthorized access to another employee's leave request",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Employees can only view their own leave requests",
            )

    return to_leave_out(req)


@hr_router.get(
    "/leave-requests",
    response_model=List[LeaveRequestOut],
    summary="List all leave requests (HR/Admin)",
)
async def hr_list_leave_requests(
    status_filter: Optional[LeaveStatus] = Query(None, alias="status"),
    current_user: User = Depends(require_hr),
):
    requests = await list_all_leave_requests(status_filter=status_filter)
    return [to_leave_out(r) for r in requests]


@hr_router.post(
    "/leave-requests/{request_id}/approve",
    response_model=LeaveRequestOut,
    summary="Approve leave request (HR/Admin)",
)
async def hr_approve_leave_request(
    request_id: str,
    body: Optional[LeaveReviewRequest] = Body(default=None),
    current_user: User = Depends(require_hr),
):
    req = await approve_leave_request(
        request_id,
        reviewer=current_user,
        comment=body.comment if body else None,
    )
    return to_leave_out(req)


@hr_router.post(
    "/leave-requests/{request_id}/reject",
    response_model=LeaveRequestOut,
    summary="Reject leave request (HR/Admin)",
)
async def hr_reject_leave_request(
    request_id: str,
    body: Optional[LeaveReviewRequest] = Body(default=None),
    current_user: User = Depends(require_hr),
):
    req = await reject_leave_request(
        request_id,
        reviewer=current_user,
        comment=body.comment if body else None,
    )
    return to_leave_out(req)
