from beanie import Document
from app.models.user import UserRole


class SecurityPolicy(Document):
    role: UserRole
    tool_name: str
    allowed: bool = True
    requires_approval: bool = False

    class Settings:
        name = "security_policies"
        indexes = [("role", "tool_name")]
