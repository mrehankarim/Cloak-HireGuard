from datetime import date
from typing import Optional
from pydantic import BaseModel, EmailStr, Field

from app.models.employee import EmploymentStatus


class EmployeeCreate(BaseModel):
    employee_id: Optional[str] = None
    user_id: Optional[str] = None
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    department: str
    designation: str
    joining_date: date
    manager_id: Optional[str] = None
    annual_leave_balance: float = Field(default=20.0, ge=0)
    sick_leave_balance: float = Field(default=10.0, ge=0)
    employment_status: EmploymentStatus = EmploymentStatus.ACTIVE


class EmployeeUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    joining_date: Optional[date] = None
    manager_id: Optional[str] = None
    annual_leave_balance: Optional[float] = Field(default=None, ge=0)
    sick_leave_balance: Optional[float] = Field(default=None, ge=0)
    employment_status: Optional[EmploymentStatus] = None


class EmployeeOut(BaseModel):
    id: str
    employee_id: str
    user_id: str
    full_name: Optional[str] = None
    email: Optional[str] = None
    department: str
    designation: str
    joining_date: date
    manager_id: Optional[str] = None
    annual_leave_balance: float
    sick_leave_balance: float
    employment_status: EmploymentStatus
