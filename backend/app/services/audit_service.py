from datetime import datetime
from typing import Optional

from app.models.audit_log import AuditDecision, AuditLog


async def record_audit_event(
    *,
    user_id: str,
    user_role: str,
    tool_name: str,
    decision: AuditDecision,
    action: Optional[str] = None,
    resource_id: Optional[str] = None,
    reason: Optional[str] = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user_id,
        user_role=user_role,
        action=action or tool_name,
        tool_name=tool_name,
        resource_id=resource_id,
        decision=decision,
        reason=reason,
        timestamp=datetime.utcnow(),
    )
    await entry.insert()
    return entry
