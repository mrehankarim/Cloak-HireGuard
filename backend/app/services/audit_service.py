import asyncio
import hashlib
import hmac
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from weakref import WeakKeyDictionary

from app.core.config import settings
from app.models.audit_log import AuditDecision, AuditLog

GENESIS_HASH = "0" * 64
LEDGER_STATE_COLLECTION = "audit_ledger_state"
LEDGER_STATE_ID = "audit_logs"

_loop_locks: "WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Lock]" = WeakKeyDictionary()


def _get_chain_lock() -> asyncio.Lock:
    loop = asyncio.get_running_loop()
    lock = _loop_locks.get(loop)
    if lock is None:
        lock = asyncio.Lock()
        _loop_locks[loop] = lock
    return lock


def _derive_ledger_key() -> bytes:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        b"hireguard-audit-ledger-v1",
        hashlib.sha256,
    ).digest()


def _now_utc_ms() -> datetime:
    now = datetime.now(timezone.utc)
    ms = now.microsecond // 1000
    return now.replace(microsecond=ms * 1000, tzinfo=None)


def _timestamp_ms(dt: datetime) -> int:
    if dt.tzinfo is None:
        dt_utc = dt.replace(tzinfo=timezone.utc)
    else:
        dt_utc = dt.astimezone(timezone.utc)
    epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)
    delta = dt_utc - epoch
    return (delta.days * 86400 + delta.seconds) * 1000 + (delta.microseconds // 1000)


def _enum_str(val: Any) -> str:
    return val.value if hasattr(val, "value") else str(val)


def compute_audit_entry_hash(
    *,
    seq: int,
    prev_hash: str,
    timestamp: datetime,
    user_id: str,
    user_role: Any,
    action: Optional[str],
    tool_name: str,
    resource_id: Optional[str],
    decision: Any,
    reason: Optional[str],
) -> str:
    """Compute a canonical HMAC-SHA256 digest binding an audit entry to its predecessor."""
    payload = {
        "seq": seq,
        "prev_hash": prev_hash,
        "timestamp_ms": _timestamp_ms(timestamp),
        "user_id": str(user_id),
        "user_role": _enum_str(user_role),
        "action": action or tool_name,
        "tool_name": tool_name,
        "resource_id": resource_id,
        "decision": _enum_str(decision),
        "reason": reason,
    }
    canonical = json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")
    return hmac.new(_derive_ledger_key(), canonical, hashlib.sha256).hexdigest()


async def record_audit_event(
    *,
    user_id: str,
    user_role: Any,
    tool_name: str,
    decision: AuditDecision,
    action: Optional[str] = None,
    resource_id: Optional[str] = None,
    reason: Optional[str] = None,
) -> AuditLog:
    """Append an HMAC-SHA256 hash-chained audit entry and advance the ledger checkpoint."""
    async with _get_chain_lock():
        col = AuditLog.get_motor_collection()
        state_col = col.database[LEDGER_STATE_COLLECTION]

        last_chained = await col.find_one({"seq": {"$ne": None}}, sort=[("seq", -1)])
        state = await state_col.find_one({"_id": LEDGER_STATE_ID})

        last_log_seq = (
            int(last_chained["seq"])
            if last_chained and isinstance(last_chained.get("seq"), int)
            else 0
        )
        state_seq = (
            int(state["last_seq"])
            if state and isinstance(state.get("last_seq"), int)
            else 0
        )

        if last_log_seq == 0 and state_seq == 0:
            seq = 1
            prev_hash = GENESIS_HASH
        elif last_log_seq >= state_seq and last_chained is not None:
            seq = last_log_seq + 1
            prev_hash = str(last_chained.get("entry_hash") or "")
        else:
            seq = state_seq + 1
            prev_hash = str((state or {}).get("last_hash") or "")

        ts = _now_utc_ms()
        role_str = _enum_str(user_role)
        act_str = action or tool_name
        entry_hash = compute_audit_entry_hash(
            seq=seq,
            prev_hash=prev_hash,
            timestamp=ts,
            user_id=user_id,
            user_role=role_str,
            action=act_str,
            tool_name=tool_name,
            resource_id=resource_id,
            decision=decision,
            reason=reason,
        )

        entry = AuditLog(
            seq=seq,
            prev_hash=prev_hash,
            entry_hash=entry_hash,
            user_id=user_id,
            user_role=role_str,
            action=act_str,
            tool_name=tool_name,
            resource_id=resource_id,
            decision=decision,
            reason=reason,
            timestamp=ts,
        )
        await entry.insert()
        await state_col.update_one(
            {"_id": LEDGER_STATE_ID},
            {"$set": {"last_seq": seq, "last_hash": entry_hash, "updated_at": ts}},
            upsert=True,
        )
        return entry


async def seal_legacy_audit_logs() -> int:
    """Seal pre-chain audit logs into a genesis chain once during bootstrap if none is chained yet."""
    async with _get_chain_lock():
        col = AuditLog.get_motor_collection()
        state_col = col.database[LEDGER_STATE_COLLECTION]

        has_state = await state_col.find_one({"_id": LEDGER_STATE_ID})
        has_chained = await col.find_one({"seq": {"$ne": None}})
        if has_state is not None or has_chained is not None:
            return 0

        legacy_docs = await col.find({"seq": None}).sort([("timestamp", 1), ("_id", 1)]).to_list(length=None)
        if not legacy_docs:
            return 0

        prev_hash = GENESIS_HASH
        seq = 0
        last_ts = _now_utc_ms()
        for doc in legacy_docs:
            seq += 1
            raw_ts = doc.get("timestamp")
            if isinstance(raw_ts, datetime):
                ms = raw_ts.microsecond // 1000
                ts = raw_ts.replace(microsecond=ms * 1000, tzinfo=None)
            else:
                ts = _now_utc_ms()

            entry_hash = compute_audit_entry_hash(
                seq=seq,
                prev_hash=prev_hash,
                timestamp=ts,
                user_id=str(doc.get("user_id", "")),
                user_role=doc.get("user_role", ""),
                action=doc.get("action"),
                tool_name=str(doc.get("tool_name", "")),
                resource_id=doc.get("resource_id"),
                decision=doc.get("decision", ""),
                reason=doc.get("reason"),
            )
            await col.update_one(
                {"_id": doc["_id"]},
                {
                    "$set": {
                        "seq": seq,
                        "prev_hash": prev_hash,
                        "entry_hash": entry_hash,
                        "timestamp": ts,
                    }
                },
            )
            prev_hash = entry_hash
            last_ts = ts

        await state_col.update_one(
            {"_id": LEDGER_STATE_ID},
            {"$set": {"last_seq": seq, "last_hash": prev_hash, "updated_at": last_ts}},
            upsert=True,
        )
        return seq


def _add_issue(
    issues: List[Dict[str, Any]],
    *,
    issue_type: str,
    detail: str,
    seq: Optional[int] = None,
    log_id: Optional[str] = None,
    expected_hash: Optional[str] = None,
    stored_hash: Optional[str] = None,
) -> None:
    issues.append(
        {
            "issue_type": issue_type,
            "seq": seq,
            "log_id": log_id,
            "expected_hash": expected_hash,
            "stored_hash": stored_hash,
            "detail": detail,
        }
    )


async def verify_audit_chain() -> Dict[str, Any]:
    """Recompute every HMAC-SHA256 entry from genesis and validate sequence & tail integrity."""
    col = AuditLog.get_motor_collection()
    state_col = col.database[LEDGER_STATE_COLLECTION]

    state = await state_col.find_one({"_id": LEDGER_STATE_ID})
    raw_docs = await col.find({}).to_list(length=None)
    verified_at = _now_utc_ms()

    chained_docs = [d for d in raw_docs if d.get("seq") is not None]
    unchained_docs = [d for d in raw_docs if d.get("seq") is None]
    issues: List[Dict[str, Any]] = []

    if not raw_docs and not state:
        return {
            "status": "EMPTY",
            "intact": True,
            "total_records": 0,
            "chained_records": 0,
            "verified_records": 0,
            "legacy_records": 0,
            "genesis_hash": GENESIS_HASH,
            "head_seq": None,
            "head_hash": None,
            "verified_at": verified_at,
            "issues": [],
        }

    if not raw_docs and state:
        _add_issue(
            issues,
            issue_type="LOG_WIPED",
            seq=state.get("last_seq"),
            expected_hash=state.get("last_hash"),
            detail=(
                f"Ledger checkpoint records head seq={state.get('last_seq')}, "
                "but audit_logs collection is empty."
            ),
        )
        return {
            "status": "TAMPERED",
            "intact": False,
            "total_records": 0,
            "chained_records": 0,
            "verified_records": 0,
            "legacy_records": 0,
            "genesis_hash": GENESIS_HASH,
            "head_seq": None,
            "head_hash": None,
            "verified_at": verified_at,
            "issues": issues,
        }

    chained_timestamps = [
        _timestamp_ms(d["timestamp"])
        for d in chained_docs
        if isinstance(d.get("timestamp"), datetime)
    ]
    genesis_ts_ms = min(chained_timestamps) if chained_timestamps else None

    legacy_records = 0
    for doc in unchained_docs:
        doc_id = str(doc.get("_id"))
        if doc.get("prev_hash") is not None or doc.get("entry_hash") is not None:
            _add_issue(
                issues,
                issue_type="PARTIAL_CHAIN_FIELDS",
                log_id=doc_id,
                stored_hash=doc.get("entry_hash"),
                detail=f"Record {doc_id} is missing 'seq' despite having chain hash metadata.",
            )
            continue

        raw_ts = doc.get("timestamp")
        if genesis_ts_ms is not None and isinstance(raw_ts, datetime) and _timestamp_ms(raw_ts) > genesis_ts_ms:
            _add_issue(
                issues,
                issue_type="UNHASHED_POST_GENESIS",
                log_id=doc_id,
                detail=f"Record {doc_id} was inserted without hash chaining after genesis was established.",
            )
        elif not chained_docs and state is not None:
            _add_issue(
                issues,
                issue_type="UNHASHED_POST_GENESIS",
                log_id=doc_id,
                detail=f"Record {doc_id} has no sequence or hash while ledger state expects chained entries.",
            )
        else:
            legacy_records += 1

    if not chained_docs:
        if state is not None and not issues:
            _add_issue(
                issues,
                issue_type="MISSING_CHAINED_RECORDS",
                seq=state.get("last_seq"),
                expected_hash=state.get("last_hash"),
                detail="Ledger checkpoint exists, but no chained audit records were found.",
            )
        intact = len(issues) == 0
        return {
            "status": "LEGACY_ONLY" if intact else "TAMPERED",
            "intact": intact,
            "total_records": len(raw_docs),
            "chained_records": 0,
            "verified_records": 0,
            "legacy_records": legacy_records,
            "genesis_hash": GENESIS_HASH,
            "head_seq": None,
            "head_hash": None,
            "verified_at": verified_at,
            "issues": issues,
        }

    def _sort_key(d: Dict[str, Any]) -> tuple[int, int, str]:
        raw_seq = d.get("seq")
        if isinstance(raw_seq, int) and not isinstance(raw_seq, bool):
            return (0, raw_seq, str(d.get("_id")))
        return (1, 0, str(d.get("_id")))

    chained_docs.sort(key=_sort_key)

    expected_seq = 1
    expected_prev = GENESIS_HASH
    verified_records = 0
    seen_seqs: set[int] = set()
    head_seq: Optional[int] = None
    head_hash: Optional[str] = None
    can_link_prev = False

    for doc in chained_docs:
        doc_id = str(doc.get("_id"))
        raw_seq = doc.get("seq")
        if not isinstance(raw_seq, int) or isinstance(raw_seq, bool) or raw_seq < 1:
            _add_issue(
                issues,
                issue_type="INVALID_SEQUENCE",
                log_id=doc_id,
                detail=f"Record {doc_id} has invalid sequence number: {raw_seq!r}.",
            )
            can_link_prev = False
            continue

        seq = raw_seq
        row_ok = True

        if seq in seen_seqs:
            _add_issue(
                issues,
                issue_type="DUPLICATE_SEQUENCE",
                seq=seq,
                log_id=doc_id,
                detail=f"Duplicate sequence number seq={seq} detected on record {doc_id}.",
            )
            row_ok = False
        seen_seqs.add(seq)

        if seq > expected_seq:
            missing_type = "MISSING_GENESIS" if expected_seq == 1 else "MISSING_SEQUENCE"
            gap_desc = (
                f"seq=1" if expected_seq == seq - 1 else f"seq={expected_seq}..{seq - 1}"
            )
            _add_issue(
                issues,
                issue_type=missing_type,
                seq=expected_seq,
                detail=f"Missing audit ledger entry ({gap_desc}) before seq={seq}.",
            )
            row_ok = False
            expected_seq = seq

        stored_prev = str(doc.get("prev_hash") or "")
        stored_hash = str(doc.get("entry_hash") or "")

        if seq == 1:
            if not hmac.compare_digest(stored_prev, GENESIS_HASH):
                _add_issue(
                    issues,
                    issue_type="INVALID_GENESIS_LINK",
                    seq=seq,
                    log_id=doc_id,
                    expected_hash=GENESIS_HASH,
                    stored_hash=stored_prev,
                    detail="Genesis entry (seq=1) prev_hash does not match genesis anchor.",
                )
                row_ok = False
        elif can_link_prev and not hmac.compare_digest(stored_prev, expected_prev):
            _add_issue(
                issues,
                issue_type="PREV_HASH_MISMATCH",
                seq=seq,
                log_id=doc_id,
                expected_hash=expected_prev,
                stored_hash=stored_prev,
                detail=f"Entry seq={seq} prev_hash does not link to preceding entry_hash.",
            )
            row_ok = False

        raw_ts = doc.get("timestamp")
        if not isinstance(raw_ts, datetime) or not stored_hash:
            _add_issue(
                issues,
                issue_type="HASH_MISMATCH",
                seq=seq,
                log_id=doc_id,
                stored_hash=stored_hash or None,
                detail=f"Entry seq={seq} is missing a valid timestamp or entry_hash.",
            )
            row_ok = False
        else:
            expected_hash = compute_audit_entry_hash(
                seq=seq,
                prev_hash=stored_prev,
                timestamp=raw_ts,
                user_id=str(doc.get("user_id", "")),
                user_role=doc.get("user_role", ""),
                action=doc.get("action"),
                tool_name=str(doc.get("tool_name", "")),
                resource_id=doc.get("resource_id"),
                decision=doc.get("decision", ""),
                reason=doc.get("reason"),
            )
            if not hmac.compare_digest(stored_hash, expected_hash):
                _add_issue(
                    issues,
                    issue_type="HASH_MISMATCH",
                    seq=seq,
                    log_id=doc_id,
                    expected_hash=expected_hash,
                    stored_hash=stored_hash,
                    detail=f"Entry seq={seq} HMAC-SHA256 verification failed (record contents altered).",
                )
                row_ok = False

        if row_ok:
            verified_records += 1

        expected_prev = stored_hash
        head_seq = seq
        head_hash = stored_hash or None
        expected_seq = seq + 1
        can_link_prev = True

    if state and isinstance(state.get("last_seq"), int):
        ckpt_seq = int(state["last_seq"])
        ckpt_hash = str(state.get("last_hash") or "")
        if head_seq is None or head_seq < ckpt_seq:
            _add_issue(
                issues,
                issue_type="TRUNCATED_TAIL",
                seq=ckpt_seq,
                expected_hash=ckpt_hash or None,
                stored_hash=head_hash,
                detail=(
                    f"Ledger tail truncated: checkpoint expects head seq={ckpt_seq}, "
                    f"but highest present entry is seq={head_seq}."
                ),
            )
        elif head_seq == ckpt_seq and ckpt_hash and (not head_hash or not hmac.compare_digest(head_hash, ckpt_hash)):
            _add_issue(
                issues,
                issue_type="HEAD_HASH_MISMATCH",
                seq=head_seq,
                expected_hash=ckpt_hash,
                stored_hash=head_hash,
                detail=f"Head entry seq={head_seq} hash disagrees with ledger checkpoint.",
            )

    intact = len(issues) == 0
    return {
        "status": "INTACT" if intact else "TAMPERED",
        "intact": intact,
        "total_records": len(raw_docs),
        "chained_records": len(chained_docs),
        "verified_records": verified_records,
        "legacy_records": legacy_records,
        "genesis_hash": GENESIS_HASH,
        "head_seq": head_seq,
        "head_hash": head_hash,
        "verified_at": verified_at,
        "issues": issues,
    }
