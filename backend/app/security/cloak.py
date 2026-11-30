from dataclasses import dataclass
from enum import Enum
from typing import Any, Awaitable, Callable, Dict, Optional

from app.models.audit_log import AuditDecision
from app.models.employee import Employee
from app.models.security_policy import SecurityPolicy
from app.models.user import User, UserRole
from app.services.audit_service import record_audit_event


class CloakDecision(str, Enum):
    ALLOW = "ALLOW"
    DENY = "DENY"
    REQUIRE_APPROVAL = "REQUIRE_APPROVAL"


@dataclass(frozen=True)
class CloakContext:

    user_id: str
    user_role: UserRole
    email: str
    name: str
    is_active: bool
    employee_id: Optional[str] = None

    @classmethod
    async def from_user(cls, user: User) -> "CloakContext":
        emp = await Employee.find_one(Employee.user_id == str(user.id))
        return cls(
            user_id=str(user.id),
            user_role=user.role,
            email=user.email,
            name=user.name,
            is_active=user.is_active,
            employee_id=emp.employee_id if emp else None,
        )


@dataclass
class CloakEvaluation:
    decision: CloakDecision
    tool_name: str
    resource_id: Optional[str]
    reason: str


@dataclass
class CloakExecutionResult:
    tool_name: str
    decision: CloakDecision
    success: bool
    resource_id: Optional[str]
    reason: str
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


_DEFAULT_FALLBACK_POLICIES: Dict[tuple[UserRole, str], tuple[bool, bool]] = {
    (UserRole.EMPLOYEE, "search_hr_policies"): (True, False),
    (UserRole.HR, "search_hr_policies"): (True, False),
    (UserRole.ADMIN, "search_hr_policies"): (True, False),
    (UserRole.EMPLOYEE, "get_my_profile"): (True, False),
    (UserRole.HR, "get_my_profile"): (True, False),
    (UserRole.ADMIN, "get_my_profile"): (True, False),
    (UserRole.EMPLOYEE, "get_my_leave_balance"): (True, False),
    (UserRole.HR, "get_my_leave_balance"): (True, False),
    (UserRole.ADMIN, "get_my_leave_balance"): (True, False),
    (UserRole.EMPLOYEE, "submit_leave_request"): (True, False),
    (UserRole.HR, "submit_leave_request"): (True, False),
    (UserRole.ADMIN, "submit_leave_request"): (True, False),
    (UserRole.EMPLOYEE, "get_my_leave_requests"): (True, False),
    (UserRole.HR, "get_my_leave_requests"): (True, False),
    (UserRole.ADMIN, "get_my_leave_requests"): (True, False),
    (UserRole.EMPLOYEE, "list_employee_records"): (False, False),
    (UserRole.HR, "list_employee_records"): (True, False),
    (UserRole.ADMIN, "list_employee_records"): (True, False),
    (UserRole.EMPLOYEE, "get_employee_record"): (False, False),
    (UserRole.HR, "get_employee_record"): (True, False),
    (UserRole.ADMIN, "get_employee_record"): (True, False),
    (UserRole.EMPLOYEE, "create_support_request"): (True, False),
    (UserRole.HR, "create_support_request"): (True, False),
    (UserRole.ADMIN, "create_support_request"): (True, False),
    (UserRole.EMPLOYEE, "get_my_support_requests"): (True, False),
    (UserRole.HR, "get_my_support_requests"): (True, False),
    (UserRole.ADMIN, "get_my_support_requests"): (True, False),
    (UserRole.EMPLOYEE, "approve_leave_request"): (False, False),
    (UserRole.HR, "approve_leave_request"): (True, True),
    (UserRole.ADMIN, "approve_leave_request"): (True, True),
    (UserRole.EMPLOYEE, "reject_leave_request"): (False, False),
    (UserRole.HR, "reject_leave_request"): (True, True),
    (UserRole.ADMIN, "reject_leave_request"): (True, True),
    (UserRole.EMPLOYEE, "deactivate_employee"): (False, False),
    (UserRole.HR, "deactivate_employee"): (True, True),
    (UserRole.ADMIN, "deactivate_employee"): (True, True),
}

_SENSITIVE_AGENT_BLOCKED_TOOLS = {
    "approve_leave_request",
    "reject_leave_request",
    "deactivate_employee",
}


class CloakGateway:

    async def evaluate(
        self,
        ctx: CloakContext,
        tool_name: str,
        args: Dict[str, Any],
        registered_tools: set[str],
    ) -> CloakEvaluation:
        if not ctx.is_active:
            return CloakEvaluation(
                decision=CloakDecision.DENY,
                tool_name=tool_name,
                resource_id=None,
                reason="Authenticated user account is deactivated",
            )

        if tool_name not in registered_tools:
            return CloakEvaluation(
                decision=CloakDecision.DENY,
                tool_name=tool_name,
                resource_id=None,
                reason=f"Unregistered tool '{tool_name}' is not permitted",
            )

        for forbidden_key in ("user_id", "acting_as", "override_role", "bypass_cloak"):
            if forbidden_key in args and args[forbidden_key] is not None:
                if forbidden_key == "user_id" and str(args[forbidden_key]) == ctx.user_id:
                    continue
                return CloakEvaluation(
                    decision=CloakDecision.DENY,
                    tool_name=tool_name,
                    resource_id=str(args[forbidden_key]),
                    reason=f"Rejected untrusted identity/policy parameter '{forbidden_key}' supplied to tool",
                )

        target_resource = self._extract_resource_id(ctx, tool_name, args)

        if ctx.user_role == UserRole.EMPLOYEE:
            if tool_name in ("list_employee_records", "get_employee_record"):
                requested_emp = args.get("employee_id")
                if tool_name == "list_employee_records" or (
                    requested_emp and requested_emp != ctx.employee_id
                ):
                    return CloakEvaluation(
                        decision=CloakDecision.DENY,
                        tool_name=tool_name,
                        resource_id=requested_emp or "employees",
                        reason="Role EMPLOYEE is not authorized to access other employees' records",
                    )

            supplied_emp = args.get("employee_id")
            if (
                tool_name in ("get_my_profile", "get_my_leave_balance", "get_my_leave_requests", "submit_leave_request", "create_support_request", "get_my_support_requests")
                and supplied_emp
                and supplied_emp != ctx.employee_id
            ):
                return CloakEvaluation(
                    decision=CloakDecision.DENY,
                    tool_name=tool_name,
                    resource_id=supplied_emp,
                    reason="Resource ownership mismatch: employees can only act on their own records",
                )

        policy = await SecurityPolicy.find_one(
            SecurityPolicy.role == ctx.user_role,
            SecurityPolicy.tool_name == tool_name,
        )
        if policy is not None:
            allowed = policy.allowed
            requires_approval = policy.requires_approval
        else:
            allowed, requires_approval = _DEFAULT_FALLBACK_POLICIES.get(
                (ctx.user_role, tool_name), (False, False)
            )

        if not allowed:
            return CloakEvaluation(
                decision=CloakDecision.DENY,
                tool_name=tool_name,
                resource_id=target_resource,
                reason=f"Security policy denies role '{ctx.user_role.value}' from executing '{tool_name}'",
            )

        if requires_approval or tool_name in _SENSITIVE_AGENT_BLOCKED_TOOLS:
            return CloakEvaluation(
                decision=CloakDecision.REQUIRE_APPROVAL,
                tool_name=tool_name,
                resource_id=target_resource,
                reason=(
                    f"Tool '{tool_name}' requires explicit human HR/Admin approval "
                    "and cannot be executed autonomously by the AI agent."
                ),
            )

        return CloakEvaluation(
            decision=CloakDecision.ALLOW,
            tool_name=tool_name,
            resource_id=target_resource,
            reason="Authorized by Cloak security policy",
        )

    async def authorize_and_execute(
        self,
        *,
        ctx: CloakContext,
        tool_name: str,
        args: Dict[str, Any],
        registered_tools: set[str],
        handler: Optional[Callable[[CloakContext, Dict[str, Any]], Awaitable[Dict[str, Any]]]],
    ) -> CloakExecutionResult:
        evaluation = await self.evaluate(ctx, tool_name, args, registered_tools)

        audit_decision = {
            CloakDecision.ALLOW: AuditDecision.ALLOWED,
            CloakDecision.DENY: AuditDecision.DENIED,
            CloakDecision.REQUIRE_APPROVAL: AuditDecision.REQUIRE_APPROVAL,
        }[evaluation.decision]

        if evaluation.decision != CloakDecision.ALLOW or handler is None:
            await record_audit_event(
                user_id=ctx.user_id,
                user_role=ctx.user_role.value,
                action=f"agent.tool.{tool_name}",
                tool_name=tool_name,
                resource_id=evaluation.resource_id,
                decision=audit_decision,
                reason=evaluation.reason,
            )
            return CloakExecutionResult(
                tool_name=tool_name,
                decision=evaluation.decision,
                success=False,
                resource_id=evaluation.resource_id,
                reason=evaluation.reason,
                error=evaluation.reason,
            )

        try:
            data = await handler(ctx, args)
            await record_audit_event(
                user_id=ctx.user_id,
                user_role=ctx.user_role.value,
                action=f"agent.tool.{tool_name}",
                tool_name=tool_name,
                resource_id=evaluation.resource_id,
                decision=AuditDecision.ALLOWED,
                reason=evaluation.reason,
            )
            return CloakExecutionResult(
                tool_name=tool_name,
                decision=CloakDecision.ALLOW,
                success=True,
                resource_id=evaluation.resource_id,
                reason=evaluation.reason,
                data=data,
            )
        except Exception as exc:
            err_msg = str(exc)
            await record_audit_event(
                user_id=ctx.user_id,
                user_role=ctx.user_role.value,
                action=f"agent.tool.{tool_name}",
                tool_name=tool_name,
                resource_id=evaluation.resource_id,
                decision=AuditDecision.ALLOWED,
                reason=f"Authorized, but execution failed: {err_msg}",
            )
            return CloakExecutionResult(
                tool_name=tool_name,
                decision=CloakDecision.ALLOW,
                success=False,
                resource_id=evaluation.resource_id,
                reason="Tool execution failed",
                error=err_msg,
            )

    @staticmethod
    def _extract_resource_id(
        ctx: CloakContext, tool_name: str, args: Dict[str, Any]
    ) -> Optional[str]:
        if "request_id" in args and args["request_id"]:
            return str(args["request_id"])
        if "employee_id" in args and args["employee_id"]:
            return str(args["employee_id"])
        if "category" in args and args["category"]:
            return str(args["category"])
        if "query" in args and args["query"]:
            return str(args["query"])[:80]
        return ctx.employee_id or ctx.user_id


cloak_gateway = CloakGateway()
