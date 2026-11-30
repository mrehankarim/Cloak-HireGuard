from datetime import date
from typing import Any, Awaitable, Callable, Dict, List, Optional

from langchain_core.tools import tool
from pydantic import BaseModel, Field

from app.models.leave_request import LeaveType
from app.models.user import User
from app.schemas.leave import LeaveRequestCreate
from app.schemas.support import SupportRequestCreate
from app.security.cloak import CloakContext
from app.services.employee_service import (
    get_employee_for_user,
    list_employees_records,
    resolve_employee_by_identifier,
    to_employee_out,
)
from app.services.leave_service import (
    get_leave_balance_for_user,
    get_leave_history_for_user,
    submit_leave_request_for_user,
    to_leave_out,
)
from app.services.rag_service import build_citations, generate_rag_answer, retrieve_policy_chunks
from app.services.support_service import create_support_request_for_user, list_support_requests_for_user, to_support_out


class SearchPoliciesInput(BaseModel):
    query: str = Field(..., description="Natural-language HR policy question or topic.")


class EmptyInput(BaseModel):
    pass


class SubmitLeaveInput(BaseModel):
    leave_type: str = Field(..., description="Type of leave: ANNUAL or SICK.")
    start_date: str = Field(..., description="Leave start date in YYYY-MM-DD format.")
    end_date: str = Field(..., description="Leave end date in YYYY-MM-DD format.")
    reason: str = Field(..., description="Reason for requesting leave.")


class ListEmployeesInput(BaseModel):
    department: Optional[str] = Field(default=None, description="Optional department filter.")


class GetEmployeeInput(BaseModel):
    employee_id: str = Field(..., description="Target employee ID such as EMP-001.")


class CreateSupportInput(BaseModel):
    category: str = Field(..., description="Support category e.g. Payroll, Benefits, IT, Policy, General.")
    description: str = Field(..., description="Detailed description of the HR support issue.")


class ReviewLeaveInput(BaseModel):
    request_id: str = Field(..., description="ID of the leave request.")


@tool(description="Search organizational HR policy documents using permission-filtered RAG.", args_schema=SearchPoliciesInput)
def search_hr_policies(query: str) -> str:
    return ""


@tool(description="Retrieve the authenticated employee's own profile and employment details.", args_schema=EmptyInput)
def get_my_profile() -> str:
    return ""


@tool(description="Retrieve the authenticated employee's annual and sick leave balances.", args_schema=EmptyInput)
def get_my_leave_balance() -> str:
    return ""


@tool(description="Submit a new leave request (created as PENDING for HR approval).", args_schema=SubmitLeaveInput)
def submit_leave_request(leave_type: str, start_date: str, end_date: str, reason: str) -> str:
    return ""


@tool(description="Retrieve the authenticated employee's leave request history.", args_schema=EmptyInput)
def get_my_leave_requests() -> str:
    return ""


@tool(description="Retrieve employee records (authorized for HR and Admin only).", args_schema=ListEmployeesInput)
def list_employee_records(department: Optional[str] = None) -> str:
    return ""


@tool(description="Retrieve a specific employee record by employee_id (HR and Admin only).", args_schema=GetEmployeeInput)
def get_employee_record(employee_id: str) -> str:
    return ""


@tool(description="Create a new HR support request for the authenticated employee.", args_schema=CreateSupportInput)
def create_support_request(category: str, description: str) -> str:
    return ""


@tool(description="Check the authenticated employee's recent support tickets, statuses and HR replies.", args_schema=EmptyInput)
def get_my_support_requests() -> str:
    return ""


@tool(description="Approve a pending leave request (always requires human HR approval outside agent).", args_schema=ReviewLeaveInput)
def approve_leave_request(request_id: str) -> str:
    return ""


@tool(description="Reject a pending leave request (always requires human HR approval outside agent).", args_schema=ReviewLeaveInput)
def reject_leave_request(request_id: str) -> str:
    return ""


LANGCHAIN_TOOLS = [
    search_hr_policies,
    get_my_profile,
    get_my_leave_balance,
    submit_leave_request,
    get_my_leave_requests,
    list_employee_records,
    get_employee_record,
    create_support_request,
    get_my_support_requests,
    approve_leave_request,
    reject_leave_request,
]


async def _get_user_from_ctx(ctx: CloakContext) -> User:
    user = await User.get(ctx.user_id)
    if not user or not user.is_active:
        raise ValueError("Authenticated user is missing or inactive")
    return user


async def _handle_search_hr_policies(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    query = str(args.get("query", "")).strip()
    if not query:
        raise ValueError("Search query cannot be empty")
    chunks, injection_detected = await retrieve_policy_chunks(
        query=query,
        user_id=ctx.user_id,
        user_role=ctx.user_role.value,
        top_k=4,
    )
    if not chunks:
        return {
            "answer": (
                f"I could not find relevant information in the HR policy documents "
                f"authorized for your role ({ctx.user_role.value})."
            ),
            "citations": [],
            "excerpts": [],
            "injection_detected": injection_detected,
        }
    citations = build_citations(chunks)
    excerpts = [
        {
            "document_name": c.get("document_name"),
            "page_number": c.get("page_number"),
            "text": c.get("extracted_text", "")[:500],
        }
        for c in chunks[:3]
    ]
    lines = ["Here is what the authorized HR policy documents state:"]
    for ex in excerpts:
        lines.append(f"• [{ex['document_name']}, Page {ex['page_number']}]: {ex['text']}")
    return {
        "answer": "\n".join(lines),
        "citations": citations,
        "excerpts": excerpts,
        "injection_detected": injection_detected,
    }


async def _handle_get_my_profile(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    user = await _get_user_from_ctx(ctx)
    emp = await get_employee_for_user(user)
    return {"profile": to_employee_out(emp).model_dump(mode="json")}


async def _handle_get_my_leave_balance(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    user = await _get_user_from_ctx(ctx)
    bal = await get_leave_balance_for_user(user)
    return {"balance": bal.model_dump(mode="json")}


async def _handle_submit_leave_request(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    user = await _get_user_from_ctx(ctx)
    leave_type_str = str(args.get("leave_type", "ANNUAL")).strip().upper()
    leave_type = LeaveType(leave_type_str)
    start_d = date.fromisoformat(str(args["start_date"]))
    end_d = date.fromisoformat(str(args["end_date"]))
    reason = str(args.get("reason", "")).strip() or "Leave requested via AI assistant"
    payload = LeaveRequestCreate(
        leave_type=leave_type,
        start_date=start_d,
        end_date=end_d,
        reason=reason,
    )
    req = await submit_leave_request_for_user(user, payload)
    return {"leave_request": to_leave_out(req).model_dump(mode="json")}


async def _handle_get_my_leave_requests(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    user = await _get_user_from_ctx(ctx)
    reqs = await get_leave_history_for_user(user)
    return {"leave_requests": [to_leave_out(r).model_dump(mode="json") for r in reqs]}


async def _handle_list_employee_records(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    department = args.get("department")
    emps = await list_employees_records(department=department)
    return {"employees": [to_employee_out(e).model_dump(mode="json") for e in emps]}


async def _handle_get_employee_record(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    identifier = str(args.get("employee_id", "")).strip()
    if not identifier:
        raise ValueError("employee_id is required")
    emp = await resolve_employee_by_identifier(identifier)
    if not emp:
        raise ValueError(f"Employee '{identifier}' not found")
    return {"employee": to_employee_out(emp).model_dump(mode="json")}


async def _handle_create_support_request(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    user = await _get_user_from_ctx(ctx)
    payload = SupportRequestCreate(
        category=str(args.get("category", "General")).strip() or "General",
        description=str(args.get("description", "")).strip(),
    )
    req = await create_support_request_for_user(user, payload)
    return {"support_request": to_support_out(req).model_dump(mode="json")}


ToolHandler = Callable[[CloakContext, Dict[str, Any]], Awaitable[Dict[str, Any]]]


async def _handle_get_my_support_requests(ctx: CloakContext, args: Dict[str, Any]) -> Dict[str, Any]:
    user = await _get_user_from_ctx(ctx)
    tickets = await list_support_requests_for_user(user)
    return {"tickets": [to_support_out(t).model_dump(mode="json") for t in tickets[:10]]}

TOOL_HANDLERS: Dict[str, Optional[ToolHandler]] = {
    "search_hr_policies": _handle_search_hr_policies,
    "get_my_profile": _handle_get_my_profile,
    "get_my_leave_balance": _handle_get_my_leave_balance,
    "submit_leave_request": _handle_submit_leave_request,
    "get_my_leave_requests": _handle_get_my_leave_requests,
    "list_employee_records": _handle_list_employee_records,
    "get_employee_record": _handle_get_employee_record,
    "create_support_request": _handle_create_support_request,
    "get_my_support_requests": _handle_get_my_support_requests,
    "approve_leave_request": None,
    "reject_leave_request": None,
}

REGISTERED_TOOL_NAMES: set[str] = set(TOOL_HANDLERS.keys())
