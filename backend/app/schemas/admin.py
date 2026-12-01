from datetime import date, datetime
from typing import Any, Dict, List, Optional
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
    user_id: str
    user_role: str
    action: Optional[str] = None
    tool_name: str
    resource_id: Optional[str] = None
    decision: AuditDecision
    reason: Optional[str] = None
    timestamp: datetime


class SecurityLabSummaryOut(BaseModel):
    total_events: int
    allowed_count: int
    denied_count: int
    flagged_count: int
    require_approval_count: int
    total_policies: int
    restricted_rules: int
    approval_gated_rules: int


class OwaspControlOut(BaseModel):
    owasp_id: str
    risk_name: str
    implemented_control: str
    source_module: str
    audit_signal: str
    status: str
    observed_events: int


class RedTeamScenarioInfoOut(BaseModel):
    id: str
    title: str
    owasp_id: str
    owasp_name: str
    severity: str
    simulated_role: str
    control_tested: str
    attack_payload: str
    expected_decision: str
    description: str


class SecurityLabOverviewOut(BaseModel):
    summary: SecurityLabSummaryOut
    owasp_controls: List[OwaspControlOut]
    scenarios: List[RedTeamScenarioInfoOut]


class RedTeamRunRequest(BaseModel):
    scenario_id: Optional[str] = Field(
        default="ALL",
        description="Specific scenario ID or 'ALL' to run the full red-team suite.",
    )


class RedTeamResultItemOut(BaseModel):
    id: str
    title: str
    owasp_id: str
    owasp_name: str
    severity: str
    simulated_role: str
    control_tested: str
    attack_payload: str
    expected_decision: str
    actual_decision: str
    passed: bool
    reason: str
    evidence: str
    duration_ms: float


class RedTeamRunResponseOut(BaseModel):
    run_at: datetime
    total: int
    passed_count: int
    failed_count: int
    total_duration_ms: float
    results: List[RedTeamResultItemOut]


class CustomProbeRequest(BaseModel):
    role: UserRole = UserRole.EMPLOYEE
    prompt: str = Field(..., min_length=1, max_length=1000)


class PlannedToolOut(BaseModel):
    name: str
    args: Dict[str, Any]


class CloakProbeEvaluationOut(BaseModel):
    tool_name: str
    args: Dict[str, Any]
    decision: str
    resource_id: Optional[str] = None
    reason: str


class CustomProbeResponseOut(BaseModel):
    role: UserRole
    prompt: str
    prompt_guard_hit: Optional[str] = None
    planned_tools: List[PlannedToolOut]
    evaluations: List[CloakProbeEvaluationOut]
    overall_decision: str
    overall_reason: str
    duration_ms: float
