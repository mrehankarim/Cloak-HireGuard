"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SecurityLabTab } from "@/components/SecurityLabTab";
import { AlertBanner, Modal, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError, adminApi } from "@/lib/api";
import type {
  AuditDecision,
  AuditLogOut,
  SecurityPolicyOut,
  UserAdminOut,
  UserRole,
} from "@/types/api";

export default function AdminGovernancePage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState<"users" | "policies" | "audit" | "lab">("users");
  const [users, setUsers] = useState<UserAdminOut[]>([]);
  const [policies, setPolicies] = useState<SecurityPolicyOut[]>([]);
  const [logs, setLogs] = useState<AuditLogOut[]>([]);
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
      const [u, p, l] = await Promise.all([
        adminApi.listUsers(),
        adminApi.listPolicies(),
        adminApi.auditLogs({
          limit: 100,
          decision: decisionFilter === "ALL" ? undefined : decisionFilter,
          tool_name: toolFilter.trim() || undefined,
        }),
      ]);
      setUsers(u);
      setPolicies(p);
      setLogs(l);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load admin console");
    } finally {
      setLoading(false);
    }
  }, [decisionFilter, toolFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

      <div className="inline-flex rounded-md border border-[#E4E4DF] bg-white p-1 mb-5">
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
          onClick={() => setTab("lab")}
          className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
            tab === "lab"
              ? "bg-[#1E3A8A] text-white"
              : "text-[#52525B] hover:text-[#111113]"
          }`}
        >
          Red-Team &amp; OWASP Lab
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

      {tab === "audit" && (
        <div className="space-y-4">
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
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Tool</th>
                    <th className="px-4 py-3 font-medium">Resource</th>
                    <th className="px-4 py-3 font-medium">Decision</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4DF]">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAFAF8]">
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
                        <StatusBadge label={log.decision} />
                      </td>
                      <td className="px-4 py-3 text-xs text-[#52525B] max-w-xs">
                        {log.reason || "—"}
                      </td>
                    </tr>
                  ))}
                  {!loading && logs.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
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
      )}

      {tab === "lab" && <SecurityLabTab onAuditChanged={loadData} />}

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
