from datetime import date, datetime
from typing import Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field
from app.models.audit_log import AuditDecision
from app.models.user import UserRole


class CreateUserRequest(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: UserRole = UserRole.EMPLOYEE
    department: str = "General"
    designation: Optional[str] = None
    joining_date: Optional[date] = None
    manager_id: Optional[str] = None
    annual_leave_balance: float = Field(default=20.0, ge=0)
    sick_leave_balance: float = Field(default=10.0, ge=0)


class UpdateRoleRequest(BaseModel):
    role: UserRole


class UpdateStatusRequest(BaseModel):
    is_active: bool


class SecurityPolicyUpsertRequest(BaseModel):
    role: UserRole
    tool_name: str
    allowed: bool = True
    requires_approval: bool = False


class UserAdminOut(BaseModel):
    id: str
    name: str
    email: str
    role: UserRole
    is_active: bool
    employee_id: Optional[str] = None
    created_at: datetime


class SecurityPolicyOut(BaseModel):
    id: str
    role: UserRole
    tool_name: str
    allowed: bool
    requires_approval: bool


class AuditLogOut(BaseModel):
    id: str
    seq: Optional[int] = None
    prev_hash: Optional[str] = None
    entry_hash: Optional[str] = None
    user_id: str
    user_role: str
    action: Optional[str] = None
    tool_name: str
    resource_id: Optional[str] = None
    decision: AuditDecision
    reason: Optional[str] = None
    timestamp: datetime


class AuditChainIssueOut(BaseModel):
    issue_type: str
    seq: Optional[int] = None
    log_id: Optional[str] = None
    expected_hash: Optional[str] = None
    stored_hash: Optional[str] = None
    detail: str


class AuditChainVerifyOut(BaseModel):
    status: str
    intact: bool
    total_records: int
    chained_records: int
    verified_records: int
    legacy_records: int
    genesis_hash: str
    head_seq: Optional[int] = None
    head_hash: Optional[str] = None
    verified_at: datetime
    issues: List[AuditChainIssueOut]


class DlpCanaryCreateRequest(BaseModel):
    label: str = Field(..., min_length=2, max_length=100)
    token_value: str = Field(..., min_length=4, max_length=120)
    allowed_roles: List[UserRole] = Field(default_factory=list)


class DlpCanaryOut(BaseModel):
    id: str
    label: str
    token_preview: str
    allowed_roles: List[UserRole]
    is_active: bool
    trigger_count: int
    last_triggered_at: Optional[datetime] = None
    created_by: str
    created_at: datetime


class DlpStatsOut(BaseModel):
    total_dlp_events: int
    canary_triggers: int
    output_redactions: int
    inbound_scrubs: int
    active_canaries: int


class DlpOverviewOut(BaseModel):
    system_canary_masked: str
    base64_scan_enabled: bool
    stats: DlpStatsOut
    canaries: List[DlpCanaryOut]
    recent_events: List[AuditLogOut]


class ThreatSignalCountOut(BaseModel):
    signal: str
    label: str
    count: int


class ThreatUserStatusOut(BaseModel):
    user_id: str
    name: str
    email: str
    role: UserRole
    employee_id: Optional[str] = None
    score: int
    risk_level: str
    is_locked: bool
    manual_locked: bool
    lock_reason: Optional[str] = None
    blocked_count: int
    breakdown: Dict[str, int] = Field(default_factory=dict)
    last_incident_at: Optional[datetime] = None
    cooldown_expires_at: Optional[datetime] = None


class ThreatIncidentOut(BaseModel):
    id: str
    seq: Optional[int] = None
    user_id: str
    user_name: str
    user_email: str
    user_role: str
    tool_name: str
    action: str
    signal: str
    decision: str
    reason: Optional[str] = None
    timestamp: datetime


class ThreatRadarStatsOut(BaseModel):
    total_events_window: int
    allowed_count: int
    denied_count: int
    flagged_count: int
    require_approval_count: int
    elevated_users: int
    high_risk_users: int
    locked_users: int


class ThreatRadarOverviewOut(BaseModel):
    rolling_window_minutes: int
    activity_window_minutes: int
    elevated_threshold: int
    high_threshold: int
    stats: ThreatRadarStatsOut
    signal_breakdown: List[ThreatSignalCountOut]
    watchlist: List[ThreatUserStatusOut]
    recent_incidents: List[ThreatIncidentOut]


class ThreatLockRequest(BaseModel):
    locked: bool
    reason: Optional[str] = Field(default=None, max_length=240)
