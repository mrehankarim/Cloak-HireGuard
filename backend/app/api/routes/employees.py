from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import get_current_user, require_hr
from app.models.audit_log import AuditDecision
from app.models.employee import EmploymentStatus
from app.models.user import User, UserRole
from app.schemas.employee import EmployeeCreate, EmployeeOut, EmployeeUpdate
from app.services.audit_service import record_audit_event
from app.services.employee_service import (
    create_employee_record,
    deactivate_employee_record,
    get_employee_for_user,
    list_employees_records,
    resolve_employee_by_identifier,
    to_employee_out,
    update_employee_record,
)

router = APIRouter()


@router.get("/me", response_model=EmployeeOut, summary="My employee profile")
async def get_my_employee_profile(current_user: User = Depends(get_current_user)):
    emp = await get_employee_for_user(current_user)
    return to_employee_out(emp)


@router.get("", response_model=List[EmployeeOut], summary="List employees (HR/Admin)")
async def list_employees(
    department: Optional[str] = Query(None),
    employment_status: Optional[EmploymentStatus] = Query(None),
    current_user: User = Depends(require_hr),
):
    employees = await list_employees_records(
        department=department,
        employment_status=employment_status,
    )
    return [to_employee_out(emp) for emp in employees]


@router.get("/{employee_id}", response_model=EmployeeOut, summary="Get employee by ID")
async def get_employee(
    employee_id: str,
    current_user: User = Depends(get_current_user),
):
    emp = await resolve_employee_by_identifier(employee_id)
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")

    if current_user.role == UserRole.EMPLOYEE and emp.user_id != str(current_user.id):
        await record_audit_event(
            user_id=str(current_user.id),
            user_role=current_user.role,
            action="employee.read",
            tool_name="employees.get",
            resource_id=emp.employee_id,
            decision=AuditDecision.DENIED,
            reason="Attempted unauthorized access to another employee's record",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Employees can only access their own employment record",
        )

    return to_employee_out(emp)


@router.post(
    "",
    response_model=EmployeeOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create employee (HR/Admin)",
)
async def create_employee(
    body: EmployeeCreate,
    current_user: User = Depends(require_hr),
):
    emp = await create_employee_record(body, actor=current_user)
    return to_employee_out(emp)


@router.put("/{employee_id}", response_model=EmployeeOut, summary="Update employee (HR/Admin)")
async def update_employee(
    employee_id: str,
    body: EmployeeUpdate,
    current_user: User = Depends(require_hr),
):
    emp = await update_employee_record(employee_id, body, actor=current_user)
    return to_employee_out(emp)


@router.patch(
    "/{employee_id}/deactivate",
    response_model=EmployeeOut,
    summary="Deactivate employee (HR/Admin)",
)
async def deactivate_employee(
    employee_id: str,
    current_user: User = Depends(require_hr),
):
    emp = await deactivate_employee_record(employee_id, actor=current_user)
    return to_employee_out(emp)
