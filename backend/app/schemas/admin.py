from datetime import date, datetime
from typing import Optional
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
