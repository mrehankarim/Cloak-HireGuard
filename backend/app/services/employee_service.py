from typing import List, Optional
from fastapi import HTTPException, status

from app.core.security import hash_password
from app.models.audit_log import AuditDecision
from app.models.employee import Employee, EmploymentStatus
from app.models.user import User, UserRole
from app.schemas.employee import EmployeeCreate, EmployeeOut, EmployeeUpdate
from app.services.audit_service import record_audit_event


def to_employee_out(emp: Employee) -> EmployeeOut:
    return EmployeeOut(
        id=str(emp.id),
        employee_id=emp.employee_id,
        user_id=emp.user_id,
        full_name=emp.full_name,
        email=emp.email,
        department=emp.department,
        designation=emp.designation,
        joining_date=emp.joining_date,
        manager_id=emp.manager_id,
        annual_leave_balance=emp.annual_leave_balance,
        sick_leave_balance=emp.sick_leave_balance,
        employment_status=emp.employment_status,
    )


async def resolve_employee_by_identifier(identifier: str) -> Optional[Employee]:
    emp = await Employee.find_one(Employee.employee_id == identifier)
    if emp:
        return emp
    try:
        return await Employee.get(identifier)
    except Exception:
        return None


async def get_employee_for_user(user: User) -> Employee:
    emp = await Employee.find_one(Employee.user_id == str(user.id))
    if not emp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Employee profile not found for this user",
        )
    return emp


async def _next_employee_id() -> str:
    count = await Employee.count()
    seq = count + 1
    while True:
        candidate = f"EMP-{seq:03d}"
        if not await Employee.find_one(Employee.employee_id == candidate):
            return candidate
        seq += 1


async def create_employee_record(body: EmployeeCreate, actor: User) -> Employee:
    linked_user: Optional[User] = None

    if body.user_id:
        linked_user = await User.get(body.user_id)
        if not linked_user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked user not found")
    elif body.email:
        linked_user = await User.find_one(User.email == body.email)
        if not linked_user:
            if not body.full_name:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="full_name is required when creating a new user account",
                )
            linked_user = User(
                name=body.full_name,
                email=body.email,
                password_hash=hash_password(body.password or "ChangeMe123!"),
                role=UserRole.EMPLOYEE,
            )
            await linked_user.insert()
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either user_id or email must be provided",
        )

    existing_profile = await Employee.find_one(Employee.user_id == str(linked_user.id))
    if existing_profile:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An employee profile already exists for this user",
        )

    emp_code = body.employee_id or await _next_employee_id()
    if await Employee.find_one(Employee.employee_id == emp_code):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Employee ID '{emp_code}' already exists",
        )

    employee = Employee(
        employee_id=emp_code,
        user_id=str(linked_user.id),
        full_name=body.full_name or linked_user.name,
        email=body.email or linked_user.email,
        department=body.department,
        designation=body.designation,
        joining_date=body.joining_date,
        manager_id=body.manager_id,
        annual_leave_balance=body.annual_leave_balance,
        sick_leave_balance=body.sick_leave_balance,
        employment_status=body.employment_status,
    )
    await employee.insert()

    await record_audit_event(
        user_id=str(actor.id),
        user_role=actor.role,
        action="employee.create",
        tool_name="employees.create",
        resource_id=employee.employee_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Created employee {employee.employee_id}",
    )
    return employee


async def list_employees_records(
    department: Optional[str] = None,
    employment_status: Optional[EmploymentStatus] = None,
) -> List[Employee]:
    query = Employee.find()
    if department:
        query = query.find(Employee.department == department)
    if employment_status:
        query = query.find(Employee.employment_status == employment_status)
    return await query.sort(Employee.employee_id).to_list()


async def update_employee_record(identifier: str, body: EmployeeUpdate, actor: User) -> Employee:
    emp = await resolve_employee_by_identifier(identifier)
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")

    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(emp, field, value)
    await emp.save()

    await record_audit_event(
        user_id=str(actor.id),
        user_role=actor.role,
        action="employee.update",
        tool_name="employees.update",
        resource_id=emp.employee_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Updated fields: {', '.join(update_data.keys()) or 'none'}",
    )
    return emp


async def deactivate_employee_record(identifier: str, actor: User) -> Employee:
    emp = await resolve_employee_by_identifier(identifier)
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")

    if emp.user_id == str(actor.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot deactivate your own employee account",
        )

    emp.employment_status = EmploymentStatus.INACTIVE
    await emp.save()

    linked_user = await User.get(emp.user_id)
    if linked_user:
        linked_user.is_active = False
        await linked_user.save()

    await record_audit_event(
        user_id=str(actor.id),
        user_role=actor.role,
        action="employee.deactivate",
        tool_name="employees.deactivate",
        resource_id=emp.employee_id,
        decision=AuditDecision.ALLOWED,
        reason="Employee and linked user account deactivated",
    )
    return emp
