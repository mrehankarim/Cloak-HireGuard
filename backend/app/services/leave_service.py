from datetime import datetime
from typing import List, Optional
from fastapi import HTTPException, status

from app.models.audit_log import AuditDecision
from app.models.employee import Employee
from app.models.leave_request import LeaveRequest, LeaveStatus, LeaveType
from app.models.user import User
from app.schemas.leave import LeaveBalanceOut, LeaveRequestCreate, LeaveRequestOut
from app.services.audit_service import record_audit_event
from app.services.employee_service import get_employee_for_user


def compute_leave_days(req: LeaveRequest) -> float:
    if req.days is not None:
        return req.days
    return float((req.end_date - req.start_date).days + 1)


def to_leave_out(req: LeaveRequest) -> LeaveRequestOut:
    return LeaveRequestOut(
        id=str(req.id),
        employee_id=req.employee_id,
        leave_type=req.leave_type,
        start_date=req.start_date,
        end_date=req.end_date,
        days=compute_leave_days(req),
        reason=req.reason,
        status=req.status,
        reviewed_by=req.reviewed_by,
        review_comment=req.review_comment,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


async def get_leave_balance_for_user(user: User) -> LeaveBalanceOut:
    emp = await get_employee_for_user(user)
    return LeaveBalanceOut(
        employee_id=emp.employee_id,
        annual_leave_balance=emp.annual_leave_balance,
        sick_leave_balance=emp.sick_leave_balance,
    )


async def submit_leave_request_for_user(user: User, body: LeaveRequestCreate) -> LeaveRequest:
    emp = await get_employee_for_user(user)
    days = float((body.end_date - body.start_date).days + 1)

    available = (
        emp.annual_leave_balance
        if body.leave_type == LeaveType.ANNUAL
        else emp.sick_leave_balance
    )
    if days > available:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient {body.leave_type.value.lower()} leave balance "
            f"(requested {days} days, available {available} days)",
        )

    leave_req = LeaveRequest(
        employee_id=emp.employee_id,
        leave_type=body.leave_type,
        start_date=body.start_date,
        end_date=body.end_date,
        days=days,
        reason=body.reason.strip(),
        status=LeaveStatus.PENDING,
    )
    await leave_req.insert()

    await record_audit_event(
        user_id=str(user.id),
        user_role=user.role,
        action="leave.submit",
        tool_name="leave.submit_request",
        resource_id=str(leave_req.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Submitted {body.leave_type.value} leave for {days} day(s)",
    )
    return leave_req


async def get_leave_history_for_user(user: User) -> List[LeaveRequest]:
    emp = await get_employee_for_user(user)
    return (
        await LeaveRequest.find(LeaveRequest.employee_id == emp.employee_id)
        .sort(-LeaveRequest.created_at)
        .to_list()
    )


async def list_all_leave_requests(status_filter: Optional[LeaveStatus] = None) -> List[LeaveRequest]:
    query = LeaveRequest.find()
    if status_filter:
        query = query.find(LeaveRequest.status == status_filter)
    return await query.sort(-LeaveRequest.created_at).to_list()


async def _ensure_not_self_review(leave_req: LeaveRequest, reviewer: User, action_name: str) -> None:
    reviewer_emp = await Employee.find_one(Employee.user_id == str(reviewer.id))
    if reviewer_emp and reviewer_emp.employee_id == leave_req.employee_id:
        await record_audit_event(
            user_id=str(reviewer.id),
            user_role=reviewer.role,
            action=action_name,
            tool_name=action_name,
            resource_id=str(leave_req.id),
            decision=AuditDecision.DENIED,
            reason="Self-approval/review of own leave request is prohibited",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Users cannot approve or reject their own leave requests",
        )


async def approve_leave_request(
    request_id: str,
    reviewer: User,
    comment: Optional[str] = None,
) -> LeaveRequest:
    leave_req = await LeaveRequest.get(request_id)
    if not leave_req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found")

    await _ensure_not_self_review(leave_req, reviewer, "leave.approve")

    if leave_req.status != LeaveStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Leave request is already {leave_req.status.value}",
        )

    emp = await Employee.find_one(Employee.employee_id == leave_req.employee_id)
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee record not found")

    days = compute_leave_days(leave_req)
    if leave_req.leave_type == LeaveType.ANNUAL:
        if emp.annual_leave_balance < days:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Employee no longer has sufficient annual leave balance",
            )
        emp.annual_leave_balance -= days
    else:
        if emp.sick_leave_balance < days:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Employee no longer has sufficient sick leave balance",
            )
        emp.sick_leave_balance -= days

    await emp.save()

    leave_req.status = LeaveStatus.APPROVED
    leave_req.reviewed_by = str(reviewer.id)
    leave_req.review_comment = comment
    leave_req.updated_at = datetime.utcnow()
    await leave_req.save()

    await record_audit_event(
        user_id=str(reviewer.id),
        user_role=reviewer.role,
        action="leave.approve",
        tool_name="leave.approve_request",
        resource_id=str(leave_req.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Approved {leave_req.leave_type.value} leave ({days} days) for {emp.employee_id}",
    )
    return leave_req


async def reject_leave_request(
    request_id: str,
    reviewer: User,
    comment: Optional[str] = None,
) -> LeaveRequest:
    leave_req = await LeaveRequest.get(request_id)
    if not leave_req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found")

    await _ensure_not_self_review(leave_req, reviewer, "leave.reject")

    if leave_req.status != LeaveStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Leave request is already {leave_req.status.value}",
        )

    leave_req.status = LeaveStatus.REJECTED
    leave_req.reviewed_by = str(reviewer.id)
    leave_req.review_comment = comment
    leave_req.updated_at = datetime.utcnow()
    await leave_req.save()

    await record_audit_event(
        user_id=str(reviewer.id),
        user_role=reviewer.role,
        action="leave.reject",
        tool_name="leave.reject_request",
        resource_id=str(leave_req.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Rejected leave request for {leave_req.employee_id}",
    )
    return leave_req
