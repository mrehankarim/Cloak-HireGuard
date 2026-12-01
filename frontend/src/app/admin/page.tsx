"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, Plus, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DlpShieldTab } from "@/components/DlpShieldTab";
import { ThreatRadarTab } from "@/components/ThreatRadarTab";
import { AlertBanner, Modal, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError, adminApi } from "@/lib/api";
import type {
  AuditChainVerifyOut,
  AuditDecision,
  AuditLogOut,
  SecurityPolicyOut,
  UserAdminOut,
  UserRole,
} from "@/types/api";

function shortHash(hash?: string | null): string {
  if (!hash) return "—";
  if (/^0{64}$/.test(hash)) return "GENESIS (0000…0000)";
  if (hash.length <= 18) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

export default function AdminGovernancePage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState<"users" | "policies" | "audit" | "dlp" | "threat">("users");
  const [users, setUsers] = useState<UserAdminOut[]>([]);
  const [policies, setPolicies] = useState<SecurityPolicyOut[]>([]);
  const [logs, setLogs] = useState<AuditLogOut[]>([]);
  const [chainReport, setChainReport] = useState<AuditChainVerifyOut | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);
  const [decisionFilter, setDecisionFilter] = useState<AuditDecision | "ALL">("ALL");
  const [toolFilter, setToolFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"EMPLOYEE" | "HR">("EMPLOYEE");
  const [newDepartment, setNewDepartment] = useState("Engineering");
  const [newDesignation, setNewDesignation] = useState("");
  const [newAnnualLeave, setNewAnnualLeave] = useState("20");
  const [newSickLeave, setNewSickLeave] = useState("10");
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, p, l, v] = await Promise.all([
        adminApi.listUsers(),
        adminApi.listPolicies(),
        adminApi.auditLogs({
          limit: 100,
          decision: decisionFilter === "ALL" ? undefined : decisionFilter,
          tool_name: toolFilter.trim() || undefined,
        }),
        adminApi.verifyAuditChain().catch(() => null),
      ]);
      setUsers(u);
      setPolicies(p);
      setLogs(l);
      if (v) setChainReport(v);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load admin console");
    } finally {
      setLoading(false);
    }
  }, [decisionFilter, toolFilter]);

  async function handleVerifyChain() {
    setError(null);
    setSuccess(null);
    setVerifyingChain(true);
    try {
      const report = await adminApi.verifyAuditChain();
      setChainReport(report);
      const freshLogs = await adminApi
        .auditLogs({
          limit: 100,
          decision: decisionFilter === "ALL" ? undefined : decisionFilter,
          tool_name: toolFilter.trim() || undefined,
        })
        .catch(() => null);
      if (freshLogs) setLogs(freshLogs);

      if (report.intact) {
        if (report.status === "EMPTY") {
          setSuccess("Audit ledger verified: no entries recorded yet.");
        } else if (report.status === "LEGACY_ONLY") {
          setSuccess(
            `Audit scan complete: ${report.legacy_records} legacy record(s) predate cryptographic chaining.`
          );
        } else {
          setSuccess(
            `Chain verified: ${report.verified_records}/${report.chained_records} entries cryptographically intact (HMAC-SHA256).`
          );
        }
      } else {
        setError(
          `Tampering detected in audit ledger: ${report.issues.length} integrity violation(s) found.`
        );
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not verify audit chain");
    } finally {
      setVerifyingChain(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      adminApi.listUsers(),
      adminApi.listPolicies(),
      adminApi.auditLogs({
        limit: 100,
        decision: decisionFilter === "ALL" ? undefined : decisionFilter,
        tool_name: toolFilter.trim() || undefined,
      }),
      adminApi.verifyAuditChain().catch(() => null),
    ])
      .then(([u, p, l, v]) => {
        if (!active) return;
        setUsers(u);
        setPolicies(p);
        setLogs(l);
        if (v) setChainReport(v);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Failed to load admin console");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [decisionFilter, toolFilter]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreating(true);
    try {
      const created = await adminApi.createUser({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        department: newDepartment,
        designation: newDesignation.trim() || undefined,
        annual_leave_balance: Number(newAnnualLeave),
        sick_leave_balance: Number(newSickLeave),
      });
      setSuccess(
        `Created ${newRole} account for ${created.email} (${created.employee_id || "ready to sign in"}).`
      );
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewDesignation("");
      setUserModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create user");
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(userId: string, role: UserRole) {
    setError(null);
    setSuccess(null);
    try {
      await adminApi.updateUserRole(userId, role);
      setSuccess(`Updated user role to ${role}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update role");
    }
  }

  async function handleStatusToggle(u: UserAdminOut) {
    setError(null);
    setSuccess(null);
    try {
      await adminApi.updateUserStatus(u.id, !u.is_active);
      setSuccess(`${u.email} ${!u.is_active ? "activated" : "deactivated"}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update status");
    }
  }

  async function handlePolicyToggle(
    policy: SecurityPolicyOut,
    field: "allowed" | "requires_approval"
  ) {
    setError(null);
    setSuccess(null);
    try {
      await adminApi.upsertPolicy({
        role: policy.role,
        tool_name: policy.tool_name,
        allowed: field === "allowed" ? !policy.allowed : policy.allowed,
        requires_approval:
          field === "requires_approval"
            ? !policy.requires_approval
            : policy.requires_approval,
      });
      setSuccess(`Updated Cloak policy for ${policy.role} → ${policy.tool_name}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update policy");
    }
  }

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <PageHeader
        eyebrow="System Governance"
        title="Security & Administration"
        description="Single System Administrator console to provision Employee & HR logins, configure Cloak policies, and inspect audit logs."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#111113] hover:bg-[#F1F1EE]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setUserModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172554]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add HR / Employee</span>
            </button>
          </div>
        }
      />

      {error && (
        <div className="mb-4">
          <AlertBanner variant="error" message={error} onDismiss={() => setError(null)} />
        </div>
      )}
      {success && (
        <div className="mb-4">
          <AlertBanner
            variant="success"
            message={success}
            onDismiss={() => setSuccess(null)}
          />
        </div>
      )}

      <div className="inline-flex flex-wrap rounded-md border border-[#E4E4DF] bg-white p-1 mb-5">
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
            tab === "users"
              ? "bg-[#1E3A8A] text-white"
              : "text-[#52525B] hover:text-[#111113]"
          }`}
        >
          Users & Roles ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("policies")}
          className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
            tab === "policies"
              ? "bg-[#1E3A8A] text-white"
              : "text-[#52525B] hover:text-[#111113]"
          }`}
        >
          Cloak Policies ({policies.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
            tab === "audit"
              ? "bg-[#1E3A8A] text-white"
              : "text-[#52525B] hover:text-[#111113]"
          }`}
        >
          Audit Logs ({logs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("dlp")}
          className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
            tab === "dlp"
              ? "bg-[#1E3A8A] text-white"
              : "text-[#52525B] hover:text-[#111113]"
          }`}
        >
          Output DLP &amp; Canaries
        </button>
        <button
          type="button"
          onClick={() => setTab("threat")}
          className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
            tab === "threat"
              ? "bg-[#1E3A8A] text-white"
              : "text-[#52525B] hover:text-[#111113]"
          }`}
        >
          Threat Radar
        </button>
      </div>

      {tab === "users" && (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E4E4DF] bg-[#FAFAF8] flex items-center gap-2 text-xs text-[#52525B]">
            <Lock className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
            <span>
              Single Administrator model enforced: only one ADMIN account exists, and it provisions Employee & HR logins with linked employee profiles.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                <tr>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-5 py-3 font-medium">Employee ID</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4DF]">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const isAdmin = u.role === "ADMIN";
                  return (
                    <tr key={u.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#111113]">{u.name}</p>
                        <p className="text-xs text-[#71717A]">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#52525B]">
                        {u.employee_id || "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        {isAdmin ? (
                          <StatusBadge label="ADMIN" />
                        ) : (
                          <>
                            <label htmlFor={`role-${u.id}`} className="sr-only">
                              Role for {u.email}
                            </label>
                            <select
                              id={`role-${u.id}`}
                              value={u.role}
                              onChange={(e) =>
                                void handleRoleChange(u.id, e.target.value as UserRole)
                              }
                              className="h-8 rounded border border-[#D4D4CE] bg-white px-2 text-xs font-mono-tabular font-medium"
                            >
                              <option value="EMPLOYEE">EMPLOYEE</option>
                              <option value="HR">HR</option>
                            </select>
                          </>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge label={u.is_active ? "ACTIVE" : "INACTIVE"} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isSelf || isAdmin}
                          onClick={() => void handleStatusToggle(u)}
                          className="rounded border border-[#D4D4CE] bg-white px-3 py-1 text-xs font-medium text-[#111113] hover:bg-[#F1F1EE] disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {isSelf || isAdmin
                            ? "Single System Admin"
                            : u.is_active
                            ? "Deactivate"
                            : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "policies" && (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E4DF] bg-[#FAFAF8] flex items-center gap-2 text-xs text-[#52525B]">
            <ShieldAlert className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>
              Changes take effect immediately on the next Cloak tool evaluation.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                <tr>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Registered Tool</th>
                  <th className="px-5 py-3 font-medium">Allowed</th>
                  <th className="px-5 py-3 font-medium">Requires Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4DF]">
                {policies.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-5 py-3">
                      <StatusBadge label={p.role} />
                    </td>
                    <td className="px-5 py-3 font-mono-tabular text-xs font-medium text-[#111113]">
                      {p.tool_name}
                    </td>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => void handlePolicyToggle(p, "allowed")}
                        className="hover:opacity-80"
                      >
                        <StatusBadge
                          label={p.allowed ? "ALLOW" : "DENY"}
                          tone={p.allowed ? "allow" : "deny"}
                        />
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => void handlePolicyToggle(p, "requires_approval")}
                        className="hover:opacity-80"
                      >
                        <StatusBadge
                          label={p.requires_approval ? "YES" : "NO"}
                          tone={p.requires_approval ? "warn" : "neutral"}
                        />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "audit" && (() => {
        const tamperedSeqs = new Set(
          (chainReport?.issues ?? [])
            .map((i) => i.seq)
            .filter((s): s is number => typeof s === "number")
        );
        const tamperedIds = new Set(
          (chainReport?.issues ?? [])
            .map((i) => i.log_id)
            .filter((id): id is string => Boolean(id))
        );
        const chainTone = !chainReport
          ? "neutral"
          : !chainReport.intact
          ? "deny"
          : chainReport.status === "INTACT"
          ? "allow"
          : "neutral";
        const chainLabel = !chainReport
          ? "UNCHECKED"
          : chainReport.status === "INTACT"
          ? "CHAIN VERIFIED"
          : chainReport.status === "TAMPERED"
          ? "TAMPER DETECTED"
          : chainReport.status;

        return (
          <div className="space-y-4">
            {/* Cryptographic Audit Chain Verification Panel */}
            <Panel
              className={`overflow-hidden ${
                chainReport && !chainReport.intact ? "border-[#FECACA]" : ""
              }`}
            >
              <div
                className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 ${
                  chainReport && !chainReport.intact
                    ? "bg-[#FEF2F2] border-[#FECACA]"
                    : "bg-[#FAFAF8] border-[#E4E4DF]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {chainReport && !chainReport.intact ? (
                    <ShieldAlert className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#111113]">
                        Tamper-Evident Audit Ledger
                      </h2>
                      <StatusBadge label={chainLabel} tone={chainTone} />
                    </div>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      Each entry is chained with <code className="font-mono-tabular">HMAC-SHA256</code> to its predecessor (<code className="font-mono-tabular">seq</code>, <code className="font-mono-tabular">prev_hash</code>, <code className="font-mono-tabular">entry_hash</code>).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={verifyingChain}
                  onClick={() => void handleVerifyChain()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#172554] disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{verifyingChain ? "Verifying..." : "Verify Audit Chain"}</span>
                </button>
              </div>

              {chainReport && (
                <div className="p-4 space-y-3 bg-white">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded border border-[#E4E4DF] bg-[#FAFAF8] px-3 py-2">
                      <p className="font-mono-tabular text-[10px] uppercase text-[#71717A]">
                        Chained Links
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#111113]">
                        {chainReport.verified_records} / {chainReport.chained_records} intact
                      </p>
                    </div>
                    <div className="rounded border border-[#E4E4DF] bg-[#FAFAF8] px-3 py-2">
                      <p className="font-mono-tabular text-[10px] uppercase text-[#71717A]">
                        Head Sequence
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#111113]">
                        {chainReport.head_seq !== null ? `#${chainReport.head_seq}` : "—"}
                      </p>
                    </div>
                    <div className="rounded border border-[#E4E4DF] bg-[#FAFAF8] px-3 py-2">
                      <p className="font-mono-tabular text-[10px] uppercase text-[#71717A]">
                        Head Digest
                      </p>
                      <p
                        className="mt-0.5 font-mono-tabular text-xs font-medium text-[#111113] truncate"
                        title={chainReport.head_hash || undefined}
                      >
                        {shortHash(chainReport.head_hash)}
                      </p>
                    </div>
                    <div className="rounded border border-[#E4E4DF] bg-[#FAFAF8] px-3 py-2">
                      <p className="font-mono-tabular text-[10px] uppercase text-[#71717A]">
                        Last Verified
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-xs text-[#52525B] truncate">
                        {new Date(chainReport.verified_at).toLocaleTimeString()}
                        {chainReport.legacy_records > 0
                          ? ` (${chainReport.legacy_records} legacy)`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {!chainReport.intact && chainReport.issues.length > 0 && (
                    <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3.5 space-y-2">
                      <p className="text-xs font-semibold text-[#991B1B]">
                        Integrity Violations Detected ({chainReport.issues.length})
                      </p>
                      <div className="space-y-2">
                        {chainReport.issues.map((issue, idx) => (
                          <div
                            key={`${issue.issue_type}-${issue.seq ?? idx}`}
                            className="rounded border border-[#FECACA] bg-white p-2.5 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge label={issue.issue_type} tone="deny" />
                              {issue.seq !== null && (
                                <span className="font-mono-tabular font-semibold text-[#111113]">
                                  seq #{issue.seq}
                                </span>
                              )}
                              {issue.log_id && (
                                <span className="font-mono-tabular text-[11px] text-[#71717A]">
                                  id: {issue.log_id}
                                </span>
                              )}
                            </div>
                            <p className="text-[#991B1B]">{issue.detail}</p>
                            {(issue.expected_hash || issue.stored_hash) && (
                              <div className="font-mono-tabular text-[11px] text-[#52525B] space-y-0.5 pt-0.5">
                                {issue.expected_hash && (
                                  <p title={issue.expected_hash}>
                                    expected: {shortHash(issue.expected_hash)}
                                  </p>
                                )}
                                {issue.stored_hash && (
                                  <p title={issue.stored_hash}>
                                    stored:   {shortHash(issue.stored_hash)}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Panel>

            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label htmlFor="audit-dec" className="sr-only">
                  Filter by decision
                </label>
                <select
                  id="audit-dec"
                  value={decisionFilter}
                  onChange={(e) =>
                    setDecisionFilter(e.target.value as AuditDecision | "ALL")
                  }
                  className="h-10 rounded-md border border-[#D4D4CE] bg-white px-3 text-xs font-medium"
                >
                  <option value="ALL">All Decisions</option>
                  <option value="ALLOWED">ALLOWED</option>
                  <option value="DENIED">DENIED</option>
                  <option value="FLAGGED">FLAGGED</option>
                  <option value="REQUIRE_APPROVAL">REQUIRE_APPROVAL</option>
                </select>
              </div>
              <div>
                <label htmlFor="audit-tool" className="sr-only">
                  Filter by tool name
                </label>
                <input
                  id="audit-tool"
                  type="text"
                  value={toolFilter}
                  onChange={(e) => setToolFilter(e.target.value)}
                  placeholder="Exact tool name (e.g. get_employee_record)"
                  className="h-10 w-72 rounded-md border border-[#D4D4CE] bg-white px-3 text-xs"
                />
              </div>
            </div>

            <Panel className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Seq</th>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Tool</th>
                      <th className="px-4 py-3 font-medium">Resource</th>
                      <th className="px-4 py-3 font-medium">Decision</th>
                      <th className="px-4 py-3 font-medium">Ledger Hash</th>
                      <th className="px-4 py-3 font-medium">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4DF]">
                    {logs.map((log) => {
                      const isTampered =
                        (typeof log.seq === "number" && tamperedSeqs.has(log.seq)) ||
                        tamperedIds.has(log.id);
                      return (
                        <tr
                          key={log.id}
                          className={
                            isTampered ? "bg-[#FEF2F2]" : "hover:bg-[#FAFAF8]"
                          }
                        >
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#111113] whitespace-nowrap">
                            {typeof log.seq === "number" ? `#${log.seq}` : "legacy"}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#71717A] whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-xs font-mono-tabular text-[#111113]">
                            {log.user_role}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-xs font-medium text-[#111113]">
                            {log.tool_name}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-xs text-[#52525B] max-w-[140px] truncate">
                            {log.resource_id || "—"}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge label={log.decision} />
                              {isTampered && <StatusBadge label="TAMPERED" tone="deny" />}
                            </div>
                          </td>
                          <td
                            className="px-4 py-3 font-mono-tabular text-[11px] text-[#52525B] whitespace-nowrap"
                            title={
                              log.entry_hash
                                ? `entry_hash: ${log.entry_hash}\nprev_hash: ${log.prev_hash || "—"}`
                                : "Pre-chain legacy record"
                            }
                          >
                            {log.entry_hash ? (
                              <div>
                                <div className="text-[#111113]">
                                  {shortHash(log.entry_hash)}
                                </div>
                                <div className="text-[10px] text-[#71717A]">
                                  prev: {shortHash(log.prev_hash)}
                                </div>
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#52525B] max-w-xs">
                            {log.reason || "—"}
                          </td>
                        </tr>
                      );
                    })}
                    {!loading && logs.length === 0 && (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-5 py-8 text-center text-xs text-[#71717A]"
                        >
                          No audit records match the selected filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        );
      })()}

      {tab === "dlp" && <DlpShieldTab onAuditChanged={loadData} />}

      {tab === "threat" && <ThreatRadarTab onAuditChanged={loadData} />}

      <Modal
        open={userModalOpen}
        title="Add Employee or HR Account"
        description="Creates login credentials and an active employee dossier so the user can sign in immediately."
        onClose={() => setUserModalOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="au-name"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Full Name
              </label>
              <input
                id="au-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Hamza Malik"
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="au-email"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Work Email
              </label>
              <input
                id="au-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="hamza@nexaworks.com"
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="au-pw"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Password
              </label>
              <input
                id="au-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 chars"
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="au-role"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Account Role
              </label>
              <select
                id="au-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "EMPLOYEE" | "HR")}
                className="w-full h-10 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm font-mono-tabular"
              >
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="HR">HR</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="au-dept"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Department
              </label>
              <input
                id="au-dept"
                type="text"
                required
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="au-desig"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Designation
              </label>
              <input
                id="au-desig"
                type="text"
                value={newDesignation}
                onChange={(e) => setNewDesignation(e.target.value)}
                placeholder={newRole === "HR" ? "HR Specialist" : "Software Engineer"}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="au-ann"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Annual Leave (days)
              </label>
              <input
                id="au-ann"
                type="number"
                min={0}
                value={newAnnualLeave}
                onChange={(e) => setNewAnnualLeave(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="au-sick"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Sick Leave (days)
              </label>
              <input
                id="au-sick"
                type="number"
                min={0}
                value={newSickLeave}
                onChange={(e) => setNewSickLeave(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="h-10 px-4 rounded-md border border-[#D4D4CE] text-sm font-medium text-[#111113] hover:bg-[#F1F1EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="h-10 px-4 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
