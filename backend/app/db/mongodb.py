from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie

from app.core.config import settings
from app.models.user import User, UserRole
from app.models.employee import Employee
from app.models.leave_request import LeaveRequest
from app.models.document import Document
from app.models.support_request import SupportRequest
from app.models.security_policy import SecurityPolicy
from app.models.audit_log import AuditLog
from app.models.chat_session import ChatSession
from app.models.dlp_canary import DlpCanaryToken
from app.models.threat_state import ThreatState


_client: AsyncIOMotorClient | None = None

DEFAULT_SECURITY_POLICIES = [
    (UserRole.EMPLOYEE, "search_hr_policies", True, False),
    (UserRole.HR, "search_hr_policies", True, False),
    (UserRole.ADMIN, "search_hr_policies", True, False),
    (UserRole.EMPLOYEE, "get_my_profile", True, False),
    (UserRole.HR, "get_my_profile", True, False),
    (UserRole.ADMIN, "get_my_profile", True, False),
    (UserRole.EMPLOYEE, "get_my_leave_balance", True, False),
    (UserRole.HR, "get_my_leave_balance", True, False),
    (UserRole.ADMIN, "get_my_leave_balance", True, False),
    (UserRole.EMPLOYEE, "submit_leave_request", True, False),
    (UserRole.HR, "submit_leave_request", True, False),
    (UserRole.ADMIN, "submit_leave_request", True, False),
    (UserRole.EMPLOYEE, "get_my_leave_requests", True, False),
    (UserRole.HR, "get_my_leave_requests", True, False),
    (UserRole.ADMIN, "get_my_leave_requests", True, False),
    (UserRole.EMPLOYEE, "list_employee_records", False, False),
    (UserRole.HR, "list_employee_records", True, False),
    (UserRole.ADMIN, "list_employee_records", True, False),
    (UserRole.EMPLOYEE, "get_employee_record", False, False),
    (UserRole.HR, "get_employee_record", True, False),
    (UserRole.ADMIN, "get_employee_record", True, False),
    (UserRole.EMPLOYEE, "create_support_request", True, False),
    (UserRole.HR, "create_support_request", True, False),
    (UserRole.ADMIN, "create_support_request", True, False),
    (UserRole.EMPLOYEE, "get_my_support_requests", True, False),
    (UserRole.HR, "get_my_support_requests", True, False),
    (UserRole.ADMIN, "get_my_support_requests", True, False),
    (UserRole.EMPLOYEE, "approve_leave_request", False, False),
    (UserRole.HR, "approve_leave_request", True, True),
    (UserRole.ADMIN, "approve_leave_request", True, True),
    (UserRole.EMPLOYEE, "reject_leave_request", False, False),
    (UserRole.HR, "reject_leave_request", True, True),
    (UserRole.ADMIN, "reject_leave_request", True, True),
    (UserRole.EMPLOYEE, "deactivate_employee", False, False),
    (UserRole.HR, "deactivate_employee", True, True),
    (UserRole.ADMIN, "deactivate_employee", True, True),
]


async def seed_default_security_policies() -> None:
    for role, tool_name, allowed, requires_approval in DEFAULT_SECURITY_POLICIES:
        existing = await SecurityPolicy.find_one(
            SecurityPolicy.role == role,
            SecurityPolicy.tool_name == tool_name,
        )
        if not existing:
            await SecurityPolicy(
                role=role,
                tool_name=tool_name,
                allowed=allowed,
                requires_approval=requires_approval,
            ).insert()


async def connect_db() -> None:
    global _client
    _client = AsyncIOMotorClient(settings.MONGODB_URI)
    db = _client[settings.MONGODB_DB_NAME]
    await init_beanie(
        database=db,
        document_models=[
            User,
            Employee,
            LeaveRequest,
            Document,
            SupportRequest,
            SecurityPolicy,
            AuditLog,
            ChatSession,
            DlpCanaryToken,
            ThreatState,
        ],
    )
    await seed_default_security_policies()
    print(f"[DB] Connected to MongoDB › {settings.MONGODB_DB_NAME}")


async def disconnect_db() -> None:
    global _client
    if _client:
        _client.close()
        _client = None
        print("[DB] MongoDB connection closed.")
