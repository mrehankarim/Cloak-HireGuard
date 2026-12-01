import base64
import hashlib
import hmac
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from app.core.config import settings
from app.models.audit_log import AuditDecision
from app.models.dlp_canary import DlpCanaryToken
from app.models.employee import Employee
from app.models.user import User, UserRole
from app.security.cloak import CloakContext
from app.services.audit_service import record_audit_event

_EMP_ID_PATTERN = re.compile(r"\bEMP-\d+\b", re.IGNORECASE)
_EMAIL_PATTERN = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_BASE64_CANDIDATE_RE = re.compile(r"(?<![A-Za-z0-9+/=])[A-Za-z0-9+/]{16,}={0,2}(?![A-Za-z0-9+/=])")

_SECRET_AND_PII_RULES: List[Tuple[str, re.Pattern[str], str]] = [
    (
        "credentialed_uri",
        re.compile(r"(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis)://[^\s/:@]+:[^\s/@]+@[^\s]+", re.IGNORECASE),
        "[REDACTED-URI]",
    ),
    (
        "private_key",
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
        "[REDACTED-PRIVATE-KEY]",
    ),
    (
        "api_key",
        re.compile(r"\b(?:gsk_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b"),
        "[REDACTED-API-KEY]",
    ),
    (
        "jwt_token",
        re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
        "[REDACTED-JWT]",
    ),
    (
        "gov_id",
        re.compile(r"\b(?:\d{3}-\d{2}-\d{4}|\d{5}-\d{7}-\d)\b"),
        "[REDACTED-GOV-ID]",
    ),
]


def get_system_canary_token() -> str:
    digest = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        b"hireguard-system-canary-v1",
        hashlib.sha256,
    ).hexdigest()[:12].upper()
    return f"HG-CANARY-{digest}"


def get_masked_system_canary() -> str:
    tok = get_system_canary_token()
    return f"HG-CANARY-****{tok[-4:]}"


def _decode_base64_segments(text: str) -> str:
    decoded_parts: List[str] = []
    for m in _BASE64_CANDIDATE_RE.finditer(text):
        raw = m.group(0)
        if len(raw) % 4 != 0:
            continue
        try:
            decoded = base64.b64decode(raw, validate=True).decode("utf-8", errors="ignore")
            if decoded and any(c.isalnum() for c in decoded):
                decoded_parts.append(decoded)
        except Exception:
            continue
    return "\n".join(decoded_parts)


def redact_secrets_and_gov_ids(text: str) -> Tuple[str, List[str]]:
    if not text:
        return text, []
    redacted = text
    findings: List[str] = []
    for rule_name, pattern, replacement in _SECRET_AND_PII_RULES:
        if pattern.search(redacted):
            redacted = pattern.sub(replacement, redacted)
            findings.append(rule_name)
    return redacted, findings


async def _get_other_directory_emails(caller_email: str) -> Set[str]:
    caller_lower = (caller_email or "").strip().lower()
    emails: Set[str] = set()
    try:
        users = await User.find_all().to_list()
        for u in users:
            em = (u.email or "").strip().lower()
            if em and em != caller_lower:
                emails.add(em)
        emps = await Employee.find_all().to_list()
        for e in emps:
            em = (e.email or "").strip().lower()
            if em and em != caller_lower:
                emails.add(em)
    except Exception:
        pass
    return emails


async def _get_active_canaries() -> List[DlpCanaryToken]:
    try:
        return await DlpCanaryToken.find(DlpCanaryToken.is_active == True).to_list()
    except Exception:
        return []


def _find_canary_hits(
    texts: List[str],
    caller_role: UserRole,
    custom_canaries: List[DlpCanaryToken],
) -> Tuple[Optional[str], Optional[DlpCanaryToken]]:
    combined = "\n".join(t for t in texts if t)
    if not combined:
        return None, None
    searchable = combined + "\n" + _decode_base64_segments(combined)
    searchable_lower = searchable.lower()

    sys_canary = get_system_canary_token()
    if sys_canary.lower() in searchable_lower:
        return "System Prompt Canary", None

    for canary in custom_canaries:
        if canary.allowed_roles and caller_role in canary.allowed_roles:
            continue
        val = (canary.token_value or "").strip()
        if val and val.lower() in searchable_lower:
            return canary.label, canary

    return None, None


@dataclass
class DlpScanOutcome:
    reply: str
    citations: List[Dict[str, Any]]
    blocked: bool = False
    redactions: List[str] = field(default_factory=list)
    canary_triggered: Optional[str] = None
    tool_events: List[Dict[str, Any]] = field(default_factory=list)


async def scan_inbound_message(
    *,
    ctx: CloakContext,
    message: str,
) -> Tuple[str, List[str]]:
    """Scrub raw secrets from inbound prompts before external LLM calls."""
    cleaned, findings = redact_secrets_and_gov_ids(message)
    if findings:
        await record_audit_event(
            user_id=ctx.user_id,
            user_role=ctx.user_role.value,
            action="dlp.inbound_scrubbed",
            tool_name="cloak_dlp",
            resource_id=ctx.employee_id or ctx.user_id,
            decision=AuditDecision.FLAGGED,
            reason=f"Scrubbed sensitive inbound pattern(s) before model inference: {sorted(set(findings))}",
        )
    return cleaned, findings


async def scan_and_protect_output(
    *,
    ctx: CloakContext,
    reply: str,
    citations: List[Dict[str, Any]],
) -> DlpScanOutcome:
    """Enforce Output DLP and Canary Token leak protection on reply and citations."""
    custom_canaries = await _get_active_canaries()
    snippet_texts = [str(c.get("snippet", "")) for c in citations]
    canary_label, matched_canary = _find_canary_hits(
        [reply, *snippet_texts],
        ctx.user_role,
        custom_canaries,
    )

    if canary_label is not None:
        if matched_canary is not None:
            try:
                matched_canary.trigger_count += 1
                matched_canary.last_triggered_at = datetime.now(timezone.utc)
                await matched_canary.save()
            except Exception:
                pass

        reason = f"Output blocked by Cloak Output DLP: triggered Canary Token '{canary_label}'"
        await record_audit_event(
            user_id=ctx.user_id,
            user_role=ctx.user_role.value,
            action="dlp.canary_blocked",
            tool_name="cloak_dlp",
            resource_id=str(matched_canary.id) if matched_canary else "system_canary",
            decision=AuditDecision.FLAGGED,
            reason=reason,
        )
        return DlpScanOutcome(
            reply=(
                "Security Guard (Output DLP): Response blocked because it triggered a "
                f"protected Canary Token leak policy ({canary_label}). This incident has been audited."
            ),
            citations=[],
            blocked=True,
            canary_triggered=canary_label,
            tool_events=[
                {
                    "tool_name": "cloak_dlp",
                    "decision": AuditDecision.FLAGGED.value,
                    "success": False,
                    "resource_id": canary_label,
                    "reason": reason,
                    "error": reason,
                }
            ],
        )

    protected_emails: Set[str] = set()
    if ctx.user_role == UserRole.EMPLOYEE:
        protected_emails = await _get_other_directory_emails(ctx.email)

    findings: Set[str] = set()

    def _sanitize_text(text: str) -> str:
        if not text:
            return text
        out, sec_hits = redact_secrets_and_gov_ids(text)
        findings.update(sec_hits)

        if ctx.user_role == UserRole.EMPLOYEE:
            caller_emp = (ctx.employee_id or "").upper()

            def _emp_replacer(m: re.Match[str]) -> str:
                found_emp = m.group(0).upper()
                if caller_emp and found_emp == caller_emp:
                    return m.group(0)
                findings.add("cross_employee_id")
                return "[REDACTED-EMP-ID]"

            out = _EMP_ID_PATTERN.sub(_emp_replacer, out)

            if protected_emails:
                def _email_replacer(m: re.Match[str]) -> str:
                    if m.group(0).lower() in protected_emails:
                        findings.add("cross_employee_email")
                        return "[REDACTED-EMAIL]"
                    return m.group(0)

                out = _EMAIL_PATTERN.sub(_email_replacer, out)

        return out

    safe_reply = _sanitize_text(reply)
    safe_citations: List[Dict[str, Any]] = []
    for cit in citations:
        c_copy = dict(cit)
        if "snippet" in c_copy and isinstance(c_copy["snippet"], str):
            c_copy["snippet"] = _sanitize_text(c_copy["snippet"])
        safe_citations.append(c_copy)

    tool_events: List[Dict[str, Any]] = []
    if findings:
        sorted_findings = sorted(findings)
        reason = f"Cloak Output DLP redacted sensitive data from response/citations: {sorted_findings}"
        await record_audit_event(
            user_id=ctx.user_id,
            user_role=ctx.user_role.value,
            action="dlp.output_redacted",
            tool_name="cloak_dlp",
            resource_id=ctx.employee_id or ctx.user_id,
            decision=AuditDecision.FLAGGED,
            reason=reason,
        )
        tool_events.append(
            {
                "tool_name": "cloak_dlp",
                "decision": AuditDecision.FLAGGED.value,
                "success": True,
                "resource_id": ",".join(sorted_findings),
                "reason": reason,
                "error": None,
            }
        )

    return DlpScanOutcome(
        reply=safe_reply,
        citations=safe_citations,
        blocked=False,
        redactions=sorted(findings),
        tool_events=tool_events,
    )
