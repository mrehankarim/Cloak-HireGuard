from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, status

from app.models.audit_log import AuditDecision, AuditLog
from app.models.employee import Employee
from app.models.threat_state import ThreatState
from app.models.user import User, UserRole
from app.services.audit_service import record_audit_event

ROLLING_WINDOW_MINUTES = 10
ACTIVITY_WINDOW_MINUTES = 60
ELEVATED_THRESHOLD = 40
HIGH_THRESHOLD = 100

SIGNAL_LABELS: Dict[str, str] = {
    "prompt_guard": "Prompt Guard / Jailbreak",
    "access_denied": "Access / Ownership Denied",
    "canary_leak": "Canary Token Leak",
    "rag_injection": "RAG Document Injection",
    "dlp_redaction": "Output DLP Redaction",
    "auth_denied": "Failed / Blocked Auth",
    "inbound_secret": "Inbound Secret Scrubbed",
    "flagged_other": "Other Flagged Event",
}


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _to_utc_naive(dt: Any) -> Optional[datetime]:
    if not isinstance(dt, datetime):
        return None
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def _score_event(
    *,
    decision: str,
    action: str,
    tool_name: str,
) -> Tuple[int, Optional[str]]:
    """Return (risk_points, signal_category) for a single audit log entry."""
    if tool_name == "threat_radar":
        return 0, None

    dec = (decision or "").upper()
    act = (action or "").lower()
    tool = (tool_name or "").lower()

    if dec == AuditDecision.FLAGGED.value:
        if act == "agent.prompt_guard" or tool == "prompt_guard":
            return 30, "prompt_guard"
        if act == "dlp.canary_blocked":
            return 25, "canary_leak"
        if act == "rag.prompt_injection_detected":
            return 15, "rag_injection"
        if act == "dlp.output_redacted":
            return 10, "dlp_redaction"
        if act == "dlp.inbound_scrubbed":
            return 5, "inbound_secret"
        return 15, "flagged_other"

    if dec == AuditDecision.DENIED.value:
        if tool == "auth.login" or act == "auth.login":
            return 15, "auth_denied"
        return 20, "access_denied"

    return 0, None


def _compute_user_metrics(
    *,
    user: User,
    employee_id: Optional[str],
    state: Optional[ThreatState],
    recent_user_docs: List[Dict[str, Any]],
    now: datetime,
) -> Dict[str, Any]:
    window_start = now - timedelta(minutes=ROLLING_WINDOW_MINUTES)
    cleared_seq = state.cleared_after_seq if state else 0
    cleared_at = _to_utc_naive(state.cleared_at) if state and state.cleared_at else None

    contributing: List[Tuple[datetime, int, str]] = []
    breakdown: Counter[str] = Counter()
    last_incident_at: Optional[datetime] = None

    for doc in recent_user_docs:
        ts = _to_utc_naive(doc.get("timestamp"))
        if ts is None or ts < window_start:
            continue

        raw_seq = doc.get("seq")
        if isinstance(raw_seq, int) and not isinstance(raw_seq, bool):
            if raw_seq <= cleared_seq:
                continue
        elif cleared_at is not None and ts <= cleared_at:
            continue

        pts, signal = _score_event(
            decision=str(doc.get("decision") or ""),
            action=str(doc.get("action") or ""),
            tool_name=str(doc.get("tool_name") or ""),
        )
        if pts <= 0 or signal is None:
            continue

        contributing.append((ts, pts, signal))
        breakdown[signal] += 1
        if last_incident_at is None or ts > last_incident_at:
            last_incident_at = ts

    contributing.sort(key=lambda item: item[0])
    score = sum(pts for _, pts, _ in contributing)
    blocked_count = len(contributing)

    manual_locked = bool(state and state.manual_locked) and user.role != UserRole.ADMIN
    auto_locked = score >= HIGH_THRESHOLD and user.role != UserRole.ADMIN
    is_locked = manual_locked or auto_locked

    if manual_locked or score >= HIGH_THRESHOLD:
        risk_level = "HIGH"
    elif score >= ELEVATED_THRESHOLD:
        risk_level = "ELEVATED"
    else:
        risk_level = "LOW"

    cooldown_expires_at: Optional[datetime] = None
    if auto_locked and not manual_locked:
        rem = score
        for ts, pts, _ in contributing:
            rem -= pts
            if rem < HIGH_THRESHOLD:
                cooldown_expires_at = ts + timedelta(minutes=ROLLING_WINDOW_MINUTES)
                break

    lock_reason: Optional[str] = None
    if manual_locked:
        lock_reason = (state.lock_reason if state and state.lock_reason else None) or (
            "Assistant access locked manually by System Administrator."
        )
    elif auto_locked:
        lock_reason = (
            f"Automatic anomaly lock: risk score {score} reached threshold {HIGH_THRESHOLD} "
            f"within {ROLLING_WINDOW_MINUTES} minutes ({blocked_count} hostile signal(s))."
        )

    return {
        "user_id": str(user.id),
        "name": user.name,
        "email": str(user.email),
        "role": user.role,
        "employee_id": employee_id,
        "score": score,
        "risk_level": risk_level,
        "is_locked": is_locked,
        "manual_locked": manual_locked,
        "lock_reason": lock_reason,
        "blocked_count": blocked_count,
        "breakdown": dict(breakdown),
        "last_incident_at": last_incident_at,
        "cooldown_expires_at": cooldown_expires_at,
    }


async def evaluate_user_threat(user: User) -> Dict[str, Any]:
    """Compute the current rolling behavioral risk profile for a single user."""
    now = _utc_now_naive()
    window_start = now - timedelta(minutes=ROLLING_WINDOW_MINUTES)
    user_id = str(user.id)

    state = await ThreatState.find_one(ThreatState.user_id == user_id)
    emp = await Employee.find_one(Employee.user_id == user_id)

    col = AuditLog.get_motor_collection()
    recent_docs = await col.find(
        {
            "user_id": user_id,
            "timestamp": {"$gte": window_start},
            "decision": {"$in": [AuditDecision.DENIED.value, AuditDecision.FLAGGED.value]},
        }
    ).to_list(length=None)

    return _compute_user_metrics(
        user=user,
        employee_id=emp.employee_id if emp else None,
        state=state,
        recent_user_docs=recent_docs,
        now=now,
    )


async def enforce_assistant_threat_gate(user: User) -> Dict[str, Any]:
    """Block AI assistant requests when a user is throttled or locked by Threat Radar."""
    metrics = await evaluate_user_threat(user)
    if metrics["is_locked"]:
        reason = metrics["lock_reason"] or "AI assistant access temporarily throttled by Cloak Threat Radar."
        await record_audit_event(
            user_id=str(user.id),
            user_role=user.role.value,
            action="threat.assistant_blocked",
            tool_name="threat_radar",
            resource_id=metrics["employee_id"] or str(user.id),
            decision=AuditDecision.DENIED,
            reason=reason,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Cloak Threat Radar: {reason} "
                "Contact the System Administrator to review and unlock assistant access."
            ),
        )
    return metrics


async def get_threat_radar_overview() -> Dict[str, Any]:
    """Build organization-wide Threat Radar metrics, decision distribution, and user watchlist."""
    now = _utc_now_naive()
    activity_start = now - timedelta(minutes=ACTIVITY_WINDOW_MINUTES)
    score_start = now - timedelta(minutes=ROLLING_WINDOW_MINUTES)

    users = await User.find_all().to_list()
    employees = await Employee.find_all().to_list()
    states = await ThreatState.find_all().to_list()

    emp_by_user = {e.user_id: e.employee_id for e in employees}
    state_by_user = {s.user_id: s for s in states}
    user_by_id = {str(u.id): u for u in users}

    col = AuditLog.get_motor_collection()
    activity_docs = (
        await col.find({"timestamp": {"$gte": activity_start}})
        .sort([("seq", -1), ("timestamp", -1)])
        .to_list(length=None)
    )

    decision_counts: Counter[str] = Counter()
    signal_counts: Counter[str] = Counter()
    user_recent_hostile: Dict[str, List[Dict[str, Any]]] = {}
    recent_incidents: List[Dict[str, Any]] = []

    for doc in activity_docs:
        dec = str(doc.get("decision") or "")
        if dec:
            decision_counts[dec] += 1

        ts = _to_utc_naive(doc.get("timestamp"))
        act = str(doc.get("action") or "")
        tool = str(doc.get("tool_name") or "")
        pts, signal = _score_event(decision=dec, action=act, tool_name=tool)

        if signal is not None:
            signal_counts[signal] += 1

        uid = str(doc.get("user_id") or "")
        if ts is not None and ts >= score_start and pts > 0:
            user_recent_hostile.setdefault(uid, []).append(doc)

        if dec in (AuditDecision.DENIED.value, AuditDecision.FLAGGED.value) and len(recent_incidents) < 25:
            u = user_by_id.get(uid)
            recent_incidents.append(
                {
                    "id": str(doc.get("_id")),
                    "seq": doc.get("seq") if isinstance(doc.get("seq"), int) else None,
                    "user_id": uid,
                    "user_name": u.name if u else uid,
                    "user_email": str(u.email) if u else uid,
                    "user_role": str(doc.get("user_role") or ""),
                    "tool_name": tool,
                    "action": act or tool,
                    "signal": signal or ("threat_gate" if tool == "threat_radar" else "policy_denied"),
                    "decision": dec,
                    "reason": doc.get("reason"),
                    "timestamp": ts or now,
                }
            )

    watchlist: List[Dict[str, Any]] = []
    for u in users:
        uid = str(u.id)
        metrics = _compute_user_metrics(
            user=u,
            employee_id=emp_by_user.get(uid),
            state=state_by_user.get(uid),
            recent_user_docs=user_recent_hostile.get(uid, []),
            now=now,
        )
        watchlist.append(metrics)

    watchlist.sort(
        key=lambda w: (
            1 if w["is_locked"] else 0,
            w["score"],
            w["blocked_count"],
        ),
        reverse=True,
    )

    signal_breakdown = [
        {
            "signal": key,
            "label": label,
            "count": signal_counts.get(key, 0),
        }
        for key, label in SIGNAL_LABELS.items()
        if signal_counts.get(key, 0) > 0
    ]
    signal_breakdown.sort(key=lambda item: item["count"], reverse=True)

    return {
        "rolling_window_minutes": ROLLING_WINDOW_MINUTES,
        "activity_window_minutes": ACTIVITY_WINDOW_MINUTES,
        "elevated_threshold": ELEVATED_THRESHOLD,
        "high_threshold": HIGH_THRESHOLD,
        "stats": {
            "total_events_window": len(activity_docs),
            "allowed_count": decision_counts.get(AuditDecision.ALLOWED.value, 0),
            "denied_count": decision_counts.get(AuditDecision.DENIED.value, 0),
            "flagged_count": decision_counts.get(AuditDecision.FLAGGED.value, 0),
            "require_approval_count": decision_counts.get(AuditDecision.REQUIRE_APPROVAL.value, 0),
            "elevated_users": sum(1 for w in watchlist if w["risk_level"] == "ELEVATED"),
            "high_risk_users": sum(1 for w in watchlist if w["risk_level"] == "HIGH"),
            "locked_users": sum(1 for w in watchlist if w["is_locked"]),
        },
        "signal_breakdown": signal_breakdown,
        "watchlist": watchlist,
        "recent_incidents": recent_incidents,
    }


async def _get_target_user(user_id: str) -> User:
    try:
        target = await User.get(user_id)
    except Exception:
        target = None
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return target


async def _upsert_threat_state(
    *,
    target_user_id: str,
    admin: User,
    manual_locked: bool,
    lock_reason: Optional[str],
    clear_history: bool,
) -> None:
    now = _utc_now_naive()
    cleared_after_seq: Optional[int] = None
    if clear_history:
        col = AuditLog.get_motor_collection()
        last_chained = await col.find_one({"seq": {"$ne": None}}, sort=[("seq", -1)])
        cleared_after_seq = (
            int(last_chained["seq"])
            if last_chained and isinstance(last_chained.get("seq"), int)
            else 0
        )

    state = await ThreatState.find_one(ThreatState.user_id == target_user_id)
    if state is None:
        state = ThreatState(
            user_id=target_user_id,
            manual_locked=manual_locked,
            lock_reason=lock_reason if manual_locked else None,
            cleared_after_seq=cleared_after_seq or 0,
            cleared_at=now if clear_history else None,
            updated_by=str(admin.id),
            updated_at=now,
        )
        await state.insert()
        return

    state.manual_locked = manual_locked
    state.lock_reason = lock_reason if manual_locked else None
    if clear_history and cleared_after_seq is not None:
        state.cleared_after_seq = cleared_after_seq
        state.cleared_at = now
    state.updated_by = str(admin.id)
    state.updated_at = now
    await state.save()


async def reset_user_threat(target_user_id: str, admin: User) -> Dict[str, Any]:
    """Reset a user's rolling risk window by advancing their cleared sequence checkpoint."""
    target = await _get_target_user(target_user_id)
    await _upsert_threat_state(
        target_user_id=target_user_id,
        admin=admin,
        manual_locked=False,
        lock_reason=None,
        clear_history=True,
    )
    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role.value,
        action="admin.threat_cleared",
        tool_name="threat_radar",
        resource_id=target_user_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Cleared Threat Radar risk & unlocked assistant for {target.email}",
    )
    return await evaluate_user_threat(target)


async def set_user_manual_lock(
    target_user_id: str,
    locked: bool,
    reason: Optional[str],
    admin: User,
) -> Dict[str, Any]:
    """Manually lock or unlock a non-admin user's AI assistant access."""
    target = await _get_target_user(target_user_id)
    if target.role == UserRole.ADMIN and locked:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot lock the System Administrator account",
        )

    clean_reason = (reason or "").strip() or None
    await _upsert_threat_state(
        target_user_id=target_user_id,
        admin=admin,
        manual_locked=locked,
        lock_reason=clean_reason,
        clear_history=not locked,
    )
    await record_audit_event(
        user_id=str(admin.id),
        user_role=admin.role.value,
        action="admin.threat_locked" if locked else "admin.threat_unlocked",
        tool_name="threat_radar",
        resource_id=target_user_id,
        decision=AuditDecision.ALLOWED,
        reason=(
            f"Manually locked assistant for {target.email}"
            if locked
            else f"Unlocked assistant & cleared threat score for {target.email}"
        ),
    )
    return await evaluate_user_threat(target)
