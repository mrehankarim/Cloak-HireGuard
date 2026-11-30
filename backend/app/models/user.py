from datetime import datetime
from enum import Enum
from beanie import Document
from pydantic import EmailStr, Field


class UserRole(str, Enum):
    EMPLOYEE = "EMPLOYEE"
    HR = "HR"
    ADMIN = "ADMIN"


class User(Document):
    name: str
    email: EmailStr
    password_hash: str
    role: UserRole = UserRole.EMPLOYEE
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "users"
        indexes = ["email"]
