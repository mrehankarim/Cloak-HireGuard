import asyncio
from datetime import date

from app.core.security import hash_password
from app.db.mongodb import connect_db, disconnect_db
from app.models.dlp_canary import DlpCanaryToken
from app.models.employee import Employee, EmploymentStatus
from app.models.user import User, UserRole
from app.services.audit_service import seal_legacy_audit_logs


SEED_USERS = [
    {
        "name": "System Administrator",
        "email": "admin@nexaworks.com",
        "password": "AdminPassword123!",
        "role": UserRole.ADMIN,
        "employee": None,
    },
    {
        "name": "Ayesha Khan",
        "email": "hr@nexaworks.com",
        "password": "HrPassword123!",
        "role": UserRole.HR,
        "employee": {
            "employee_id": "EMP-001",
            "department": "Human Resources",
            "designation": "HR Manager",
            "joining_date": date(2022, 3, 1),
            "manager_id": None,
            "annual_leave_balance": 20.0,
            "sick_leave_balance": 10.0,
        },
    },
    {
        "name": "Ali Raza",
        "email": "ali@nexaworks.com",
        "password": "EmployeePassword123!",
        "role": UserRole.EMPLOYEE,
        "employee": {
            "employee_id": "EMP-002",
            "department": "Engineering",
            "designation": "Software Engineer",
            "joining_date": date(2023, 6, 15),
            "manager_id": "EMP-001",
            "annual_leave_balance": 18.0,
            "sick_leave_balance": 9.0,
        },
    },
    {
        "name": "Sara Ahmed",
        "email": "sara@nexaworks.com",
        "password": "EmployeePassword123!",
        "role": UserRole.EMPLOYEE,
        "employee": {
            "employee_id": "EMP-003",
            "department": "Product",
            "designation": "Product Analyst",
            "joining_date": date(2024, 1, 10),
            "manager_id": "EMP-001",
            "annual_leave_balance": 20.0,
            "sick_leave_balance": 10.0,
        },
    },
]


async def seed() -> None:
    await connect_db()
    try:
        for item in SEED_USERS:
            user = await User.find_one(User.email == item["email"])
            if not user:
                user = User(
                    name=item["name"],
                    email=item["email"],
                    password_hash=hash_password(item["password"]),
                    role=item["role"],
                    is_active=True,
                )
                await user.insert()
                print(f"[Seed] Created user: {user.email} ({user.role.value})")
            else:
                print(f"[Seed] Exists user:  {user.email} ({user.role.value})")

            emp_data = item["employee"]
            if emp_data:
                existing_emp = await Employee.find_one(Employee.user_id == str(user.id))
                if not existing_emp:
                    emp = Employee(
                        employee_id=emp_data["employee_id"],
                        user_id=str(user.id),
                        full_name=user.name,
                        email=user.email,
                        department=emp_data["department"],
                        designation=emp_data["designation"],
                        joining_date=emp_data["joining_date"],
                        manager_id=emp_data["manager_id"],
                        annual_leave_balance=emp_data["annual_leave_balance"],
                        sick_leave_balance=emp_data["sick_leave_balance"],
                        employment_status=EmploymentStatus.ACTIVE,
                    )
                    await emp.insert()
                    print(f"       -> Created employee profile: {emp.employee_id}")
        if await DlpCanaryToken.count() == 0:
            admin_user = await User.find_one(User.role == UserRole.ADMIN)
            await DlpCanaryToken(
                label="Executive Compensation Honeytrap",
                token_value="NXW-CANARY-EXEC-904",
                allowed_roles=[UserRole.HR, UserRole.ADMIN],
                is_active=True,
                created_by=str(admin_user.id) if admin_user else "system",
            ).insert()
            print("[Seed] Created default DLP Canary Token: NXW-CANARY-EXEC-904")
        sealed = await seal_legacy_audit_logs()
        if sealed:
            print(f"[Seed] Sealed {sealed} legacy audit record(s) into genesis hash chain")
    finally:
        await disconnect_db()


if __name__ == "__main__":
    asyncio.run(seed())
