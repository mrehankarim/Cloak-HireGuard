from datetime import date
from enum import Enum
from typing import Optional
from beanie import Document


class EmploymentStatus(str, Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    TERMINATED = "TERMINATED"


class Employee(Document):
    employee_id: str
    user_id: str
    full_name: Optional[str] = None
    email: Optional[str] = None
    department: str
    designation: str
    joining_date: date
    manager_id: Optional[str] = None
    annual_leave_balance: float = 20.0
    sick_leave_balance: float = 10.0
    employment_status: EmploymentStatus = EmploymentStatus.ACTIVE

    class Settings:
        name = "employees"
        indexes = ["user_id", "employee_id", "department"]
