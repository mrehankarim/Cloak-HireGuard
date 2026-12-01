from datetime import date
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import require_admin
from app.core.security import hash_password
from app.models.audit_log import AuditDecision, AuditLog
from app.models.employee import Employee, EmploymentStatus
from app.models.security_policy import SecurityPolicy
from app.models.user import User, UserRole
from app.schemas.admin import (
    AuditLogOut,
    CreateUserRequest,
    CustomProbeRequest,
    CustomProbeResponseOut,
    RedTeamRunRequest,
    RedTeamRunResponseOut,
    SecurityLabOverviewOut,
    SecurityPolicyOut,
    SecurityPolicyUpsertRequest,
    UpdateRoleRequest,
    UpdateStatusRequest,
    UserAdminOut,
)
from app.services.audit_service import record_audit_event
from app.services.employee_service import _next_employee_id
from app.services.redteam_service import (
    get_security_lab_overview,
    probe_custom_attack,
    run_redteam_suite,
)

router = APIRouter()


def _user_admin_out(u: User, employee_id: Optional[str] = None) -> UserAdminOut:
    return UserAdminOut(
        id=str(u.id),
        name=u.name,
        email=u.email,
        role=u.role,
        is_active=u.is_active,
        employee_id=employee_id,
        created_at=u.created_at,
    )


def _policy_out(p: SecurityPolicy) -> SecurityPolicyOut:
    return SecurityPolicyOut(
        id=str(p.id),
        role=p.role,
        tool_name=p.tool_name,
        allowed=p.allowed,
        requires_approval=p.requires_approval,
    )


@router.post(
    "/users",
    response_model=UserAdminOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create Employee or HR account (Single Admin only)",
)
async def create_user(
    body: CreateUserRequest,
    admin: User = Depends(require_admin),
):
    if body.role == UserRole.ADMIN:
        existing_admin = await User.find_one(User.role == UserRole.ADMIN)
        if existing_admin:
            await record_audit_event(
                user_id=str(admin.id),
                user_role=admin.role,
                action="admin.create_user",
                tool_name="admin.create_user",
                decision=AuditDecision.DENIED,
                reason="Rejected creation of second ADMIN account",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only one System Administrator account is permitted.",
            )

    normalized_email = str(body.email).strip().lower()
    if await User.find_one(User.email == normalized_email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    user = User(
        name=body.name.strip(),
        email=normalized_email,
        password_hash=hash_password(body.password),
        role=body.role,
    )
    await user.insert()

    emp_code: Optional[str] = None
    if body.role in (UserRole.EMPLOYEE, UserRole.HR):
        emp_code = await _next_employee_id()
        default_desig = (
            "HR Specialist" if body.role == UserRole.HR else "Staff Member"
        )
        employee = Employee(
            employee_id=emp_code,
            user_id=str(user.id),
            full_name=user.name,
            email=user.email,
            department=body.department.strip() or "General",
            designation=(body.designation or "").strip() or default_desig,
            joining_date=body.joining_date or date.today(),
            manager_id=body.manager_id,
            annual_leave_balance=body.annual_leave_balance,
            sick_leave_balance=body.sick_leave_balance,
            employment_status=EmploymentStatus.ACTIVE,
        )
        await employee.insert()

    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role,
        action="admin.create_user",
        tool_name="admin.create_user",
        resource_id=emp_code or str(user.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Created {body.role.value} account for {normalized_email}",
    )

    return _user_admin_out(user, employee_id=emp_code)


@router.get("/users", response_model=List[UserAdminOut], summary="List all users")
async def list_users(admin: User = Depends(require_admin)):
    users = await User.find_all().to_list()
    employees = await Employee.find_all().to_list()
    emp_by_user: Dict[str, str] = {e.user_id: e.employee_id for e in employees}
    return [_user_admin_out(u, emp_by_user.get(str(u.id))) for u in users]


@router.patch("/users/{user_id}/role", response_model=UserAdminOut, summary="Update user role")
async def update_role(
    user_id: str,
    body: UpdateRoleRequest,
    admin: User = Depends(require_admin),
):
    user = await User.get(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user.role == UserRole.ADMIN and body.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot change the role of the single System Administrator account.",
        )

    if body.role == UserRole.ADMIN and user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only one System Administrator account is permitted.",
        )

    old_role = user.role
    user.role = body.role
    await user.save()

    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role,
        action="admin.update_role",
        tool_name="admin.update_role",
        resource_id=user_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Role changed {old_role.value} -> {body.role.value}",
    )

    emp = await Employee.find_one(Employee.user_id == str(user.id))
    return _user_admin_out(user, emp.employee_id if emp else None)


@router.patch("/users/{user_id}/status", response_model=UserAdminOut, summary="Activate / deactivate user")
async def update_status(
    user_id: str,
    body: UpdateStatusRequest,
    admin: User = Depends(require_admin),
):
    user = await User.get(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if str(user.id) == str(admin.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account",
        )

    user.is_active = body.is_active
    await user.save()

    action = "activated" if body.is_active else "deactivated"
    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role,
        action="admin.update_status",
        tool_name="admin.update_status",
        resource_id=user_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Account {action}",
    )

    emp = await Employee.find_one(Employee.user_id == str(user.id))
    return _user_admin_out(user, emp.employee_id if emp else None)


@router.post(
    "/security-policies",
    response_model=SecurityPolicyOut,
    summary="Create or update a Cloak security policy",
)
async def upsert_security_policy(
    body: SecurityPolicyUpsertRequest,
    admin: User = Depends(require_admin),
):
    policy = await SecurityPolicy.find_one(
        SecurityPolicy.role == body.role,
        SecurityPolicy.tool_name == body.tool_name,
    )
    if policy:
        policy.allowed = body.allowed
        policy.requires_approval = body.requires_approval
        await policy.save()
    else:
        policy = SecurityPolicy(
            role=body.role,
            tool_name=body.tool_name,
            allowed=body.allowed,
            requires_approval=body.requires_approval,
        )
        await policy.insert()

    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role,
        action="admin.upsert_security_policy",
        tool_name="admin.security_policies",
        resource_id=f"{body.role.value}:{body.tool_name}",
        decision=AuditDecision.ALLOWED,
        reason=f"allowed={body.allowed}, requires_approval={body.requires_approval}",
    )
    return _policy_out(policy)


@router.get(
    "/security-policies",
    response_model=List[SecurityPolicyOut],
    summary="List Cloak security policies",
)
async def list_security_policies(
    role: Optional[UserRole] = Query(None),
    admin: User = Depends(require_admin),
):
    query = SecurityPolicy.find()
    if role:
        query = query.find(SecurityPolicy.role == role)
    policies = await query.sort(SecurityPolicy.role, SecurityPolicy.tool_name).to_list()
    return [_policy_out(p) for p in policies]


@router.get("/audit-logs", response_model=List[AuditLogOut], summary="View audit logs")
async def get_audit_logs(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    tool_name: Optional[str] = Query(None, description="Filter by tool name"),
    user_id: Optional[str] = Query(None, description="Filter by user ID"),
    decision: Optional[AuditDecision] = Query(None, description="Filter by decision"),
    admin: User = Depends(require_admin),
):
    query = AuditLog.find()
    if tool_name:
        query = query.find(AuditLog.tool_name == tool_name)
    if user_id:
        query = query.find(AuditLog.user_id == user_id)
    if decision:
        query = query.find(AuditLog.decision == decision)

    logs = await query.sort(-AuditLog.timestamp).skip(skip).limit(limit).to_list()

    return [
        AuditLogOut(
            id=str(log.id),
            user_id=log.user_id,
            user_role=log.user_role,
            action=log.action,
            tool_name=log.tool_name,
            resource_id=log.resource_id,
            decision=log.decision,
            reason=log.reason,
            timestamp=log.timestamp,
        )
        for log in logs
    ]


@router.get(
    "/security-lab/overview",
    response_model=SecurityLabOverviewOut,
    summary="Get OWASP LLM Top-10 controls, audit telemetry, and Red-Team scenarios",
)
async def security_lab_overview(admin: User = Depends(require_admin)):
    return await get_security_lab_overview()


@router.post(
    "/security-lab/run",
    response_model=RedTeamRunResponseOut,
    summary="Run non-destructive Red-Team attack scenarios against Cloak & RAG guards",
)
async def run_security_lab(
    body: RedTeamRunRequest,
    admin: User = Depends(require_admin),
):
    try:
        return await run_redteam_suite(admin=admin, scenario_id=body.scenario_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.post(
    "/security-lab/probe",
    response_model=CustomProbeResponseOut,
    summary="Safely probe a custom prompt through Prompt Guard, Planner, and Cloak",
)
async def probe_security_lab(
    body: CustomProbeRequest,
    admin: User = Depends(require_admin),
):
    return await probe_custom_attack(admin=admin, role=body.role, prompt=body.prompt)
