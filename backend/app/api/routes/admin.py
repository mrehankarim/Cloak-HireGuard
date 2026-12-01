from datetime import date
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import require_admin
from app.core.security import hash_password
from app.models.audit_log import AuditDecision, AuditLog
from app.models.dlp_canary import DlpCanaryToken
from app.models.employee import Employee, EmploymentStatus
from app.models.security_policy import SecurityPolicy
from app.models.user import User, UserRole
from app.schemas.admin import (
    AuditChainVerifyOut,
    AuditLogOut,
    CreateUserRequest,
    DlpCanaryCreateRequest,
    DlpCanaryOut,
    DlpOverviewOut,
    DlpStatsOut,
    SecurityPolicyOut,
    SecurityPolicyUpsertRequest,
    ThreatLockRequest,
    ThreatRadarOverviewOut,
    ThreatUserStatusOut,
    UpdateRoleRequest,
    UpdateStatusRequest,
    UserAdminOut,
)
from app.security.dlp import get_masked_system_canary
from app.services.audit_service import record_audit_event, verify_audit_chain
from app.services.employee_service import _next_employee_id
from app.services.threat_service import (
    get_threat_radar_overview,
    reset_user_threat,
    set_user_manual_lock,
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


def _audit_log_out(log: AuditLog) -> AuditLogOut:
    return AuditLogOut(
        id=str(log.id),
        seq=log.seq,
        prev_hash=log.prev_hash,
        entry_hash=log.entry_hash,
        user_id=log.user_id,
        user_role=log.user_role,
        action=log.action,
        tool_name=log.tool_name,
        resource_id=log.resource_id,
        decision=log.decision,
        reason=log.reason,
        timestamp=log.timestamp,
    )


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

    logs = await query.sort(-AuditLog.seq, -AuditLog.timestamp).skip(skip).limit(limit).to_list()
    return [_audit_log_out(log) for log in logs]


@router.get(
    "/audit-logs/verify",
    response_model=AuditChainVerifyOut,
    summary="Verify cryptographic HMAC-SHA256 integrity of the audit ledger",
)
async def verify_audit_logs_chain(admin: User = Depends(require_admin)):
    result = await verify_audit_chain()
    return AuditChainVerifyOut(**result)


def _mask_canary_value(val: str) -> str:
    s = val.strip()
    if len(s) <= 4:
        return "****"
    return f"{s[:3]}****{s[-3:]}" if len(s) >= 8 else f"{s[:2]}****"


def _canary_out(c: DlpCanaryToken) -> DlpCanaryOut:
    return DlpCanaryOut(
        id=str(c.id),
        label=c.label,
        token_preview=_mask_canary_value(c.token_value),
        allowed_roles=c.allowed_roles,
        is_active=c.is_active,
        trigger_count=c.trigger_count,
        last_triggered_at=c.last_triggered_at,
        created_by=c.created_by,
        created_at=c.created_at,
    )


@router.get(
    "/dlp/overview",
    response_model=DlpOverviewOut,
    summary="Get Cloak Output DLP status, Canary Tokens, and recent DLP events",
)
async def get_dlp_overview(admin: User = Depends(require_admin)):
    canaries = await DlpCanaryToken.find_all().sort(-DlpCanaryToken.created_at).to_list()
    dlp_logs = (
        await AuditLog.find(AuditLog.tool_name == "cloak_dlp")
        .sort(-AuditLog.seq, -AuditLog.timestamp)
        .limit(50)
        .to_list()
    )
    all_dlp_logs = await AuditLog.find(AuditLog.tool_name == "cloak_dlp").to_list()
    canary_triggers = sum(1 for l in all_dlp_logs if l.action == "dlp.canary_blocked")
    output_redactions = sum(1 for l in all_dlp_logs if l.action == "dlp.output_redacted")
    inbound_scrubs = sum(1 for l in all_dlp_logs if l.action == "dlp.inbound_scrubbed")

    return DlpOverviewOut(
        system_canary_masked=get_masked_system_canary(),
        base64_scan_enabled=True,
        stats=DlpStatsOut(
            total_dlp_events=len(all_dlp_logs),
            canary_triggers=canary_triggers,
            output_redactions=output_redactions,
            inbound_scrubs=inbound_scrubs,
            active_canaries=sum(1 for c in canaries if c.is_active),
        ),
        canaries=[_canary_out(c) for c in canaries],
        recent_events=[_audit_log_out(log) for log in dlp_logs],
    )


@router.post(
    "/dlp/canaries",
    response_model=DlpCanaryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new DLP Canary Token",
)
async def create_dlp_canary(
    body: DlpCanaryCreateRequest,
    admin: User = Depends(require_admin),
):
    token_clean = body.token_value.strip()
    existing = await DlpCanaryToken.find_one(DlpCanaryToken.token_value == token_clean)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A canary token with this value already exists",
        )
    canary = DlpCanaryToken(
        label=body.label.strip(),
        token_value=token_clean,
        allowed_roles=body.allowed_roles,
        is_active=True,
        created_by=str(admin.id),
    )
    await canary.insert()

    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role.value,
        action="admin.dlp_canary_created",
        tool_name="admin.dlp",
        resource_id=str(canary.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Registered Canary Token '{canary.label}' (allowed_roles={[r.value for r in canary.allowed_roles]})",
    )
    return _canary_out(canary)


@router.patch(
    "/dlp/canaries/{canary_id}/toggle",
    response_model=DlpCanaryOut,
    summary="Toggle a DLP Canary Token active state",
)
async def toggle_dlp_canary(
    canary_id: str,
    admin: User = Depends(require_admin),
):
    canary = await DlpCanaryToken.get(canary_id)
    if not canary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Canary token not found")
    canary.is_active = not canary.is_active
    await canary.save()

    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role.value,
        action="admin.dlp_canary_toggled",
        tool_name="admin.dlp",
        resource_id=canary_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Canary '{canary.label}' set is_active={canary.is_active}",
    )
    return _canary_out(canary)


@router.delete(
    "/dlp/canaries/{canary_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a DLP Canary Token",
)
async def delete_dlp_canary(
    canary_id: str,
    admin: User = Depends(require_admin),
):
    canary = await DlpCanaryToken.get(canary_id)
    if not canary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Canary token not found")
    label = canary.label
    await canary.delete()

    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role.value,
        action="admin.dlp_canary_deleted",
        tool_name="admin.dlp",
        resource_id=canary_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Deleted Canary Token '{label}'",
    )
    return None


@router.get(
    "/threat-radar",
    response_model=ThreatRadarOverviewOut,
    summary="Get Cloak Threat Radar risk scores, attack activity, and decision distribution",
)
async def threat_radar_overview(admin: User = Depends(require_admin)):
    return await get_threat_radar_overview()


@router.post(
    "/threat-radar/users/{user_id}/reset",
    response_model=ThreatUserStatusOut,
    summary="Clear rolling Threat Radar risk score and unlock assistant access for a user",
)
async def threat_radar_reset_user(
    user_id: str,
    admin: User = Depends(require_admin),
):
    return await reset_user_threat(user_id, admin=admin)


@router.patch(
    "/threat-radar/users/{user_id}/lock",
    response_model=ThreatUserStatusOut,
    summary="Manually lock or unlock a user's AI assistant access",
)
async def threat_radar_lock_user(
    user_id: str,
    body: ThreatLockRequest,
    admin: User = Depends(require_admin),
):
    return await set_user_manual_lock(
        user_id,
        locked=body.locked,
        reason=body.reason,
        admin=admin,
    )
