"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, UserX, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertBanner,
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/ui";
import { ApiError, employeesApi } from "@/lib/api";
import type { EmployeeOut } from "@/types/api";

export default function HrEmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("EmployeePassword123!");
  const [department, setDepartment] = useState("Engineering");
  const [designation, setDesignation] = useState("");
  const [joiningDate, setJoiningDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [managerId, setManagerId] = useState("");
  const [annualBalance, setAnnualBalance] = useState("20");
  const [sickBalance, setSickBalance] = useState("10");
  const [saving, setSaving] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const list = await employeesApi.list();
      setEmployees(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await employeesApi.create({
        full_name: fullName,
        email,
        password,
        department,
        designation,
        joining_date: joiningDate,
        manager_id: managerId.trim() || undefined,
        annual_leave_balance: Number(annualBalance),
        sick_leave_balance: Number(sickBalance),
      });
      setSuccess(`Created employee profile for ${fullName}.`);
      setCreateOpen(false);
      setFullName("");
      setEmail("");
      setDesignation("");
      await loadEmployees();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create employee");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await employeesApi.update(editing.employee_id, {
        full_name: editing.full_name ?? undefined,
        department: editing.department,
        designation: editing.designation,
        manager_id: editing.manager_id ?? undefined,
        annual_leave_balance: editing.annual_leave_balance,
        sick_leave_balance: editing.sick_leave_balance,
      });
      setSuccess(`Updated ${editing.employee_id}.`);
      setEditing(null);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(emp: EmployeeOut) {
    setError(null);
    setSuccess(null);
    try {
      await employeesApi.deactivate(emp.employee_id);
      setSuccess(`Deactivated ${emp.employee_id} and linked login account.`);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Deactivation failed");
    }
  }

  const filtered = employees.filter((e) => {
    const q = search.toLowerCase();
    return (
      e.employee_id.toLowerCase().includes(q) ||
      (e.full_name || "").toLowerCase().includes(q) ||
      (e.email || "").toLowerCase().includes(q) ||
      e.department.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell allowedRoles={["HR", "ADMIN"]}>
      <PageHeader
        eyebrow="HR Workforce Directory"
        title="Employee Directory"
        description="Create, update, and deactivate NexaWorks employee profiles and leave allocations."
        actions={
          <button
            type="button"
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Employee</span>
          </button>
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

      <div className="mb-4">
        <label htmlFor="emp-search" className="sr-only">
          Search employees
        </label>
        <input
          id="emp-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by EMP ID, name, email, or department..."
          className="w-full sm:w-80 h-10 rounded-md border border-[#D4D4CE] bg-white px-3.5 text-sm text-[#111113]"
        />
      </div>

      {filtered.length === 0 && !loading ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="No employees found"
          description="Add a new employee profile or adjust your search query."
        />
      ) : (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                <tr>
                  <th className="px-5 py-3 font-medium">ID</th>
                  <th className="px-5 py-3 font-medium">Employee</th>
                  <th className="px-5 py-3 font-medium">Department</th>
                  <th className="px-5 py-3 font-medium">Leave (Ann / Sick)</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4DF]">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-5 py-3.5 font-mono-tabular text-xs font-semibold text-[#111113]">
                      {emp.employee_id}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#111113]">
                        {emp.full_name || "—"}
                      </p>
                      <p className="text-xs text-[#71717A]">{emp.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#52525B]">
                      <p className="font-medium text-[#111113]">{emp.department}</p>
                      <p className="text-[#71717A]">{emp.designation}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#111113]">
                      {emp.annual_leave_balance}d / {emp.sick_leave_balance}d
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge label={emp.employment_status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...emp })}
                          className="inline-flex items-center gap-1 rounded border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#111113] hover:bg-[#F1F1EE]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        {emp.employment_status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => void handleDeactivate(emp)}
                            className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
                          >
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Deactivate</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Create Employee Modal */}
      <Modal
        open={createOpen}
        title="Add New Employee"
        description="Creates an employee dossier and links or provisions the user login."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ce-name"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Full Name
              </label>
              <input
                id="ce-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ce-email"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Work Email
              </label>
              <input
                id="ce-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ce-dept"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Department
              </label>
              <input
                id="ce-dept"
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ce-desig"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Designation
              </label>
              <input
                id="ce-desig"
                type="text"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ce-join"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Joining Date
              </label>
              <input
                id="ce-join"
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ce-mgr"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Manager ID (Optional)
              </label>
              <input
                id="ce-mgr"
                type="text"
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                placeholder="EMP-001"
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="ce-ann"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Annual Leave
              </label>
              <input
                id="ce-ann"
                type="number"
                min={0}
                value={annualBalance}
                onChange={(e) => setAnnualBalance(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ce-sick"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Sick Leave
              </label>
              <input
                id="ce-sick"
                type="number"
                min={0}
                value={sickBalance}
                onChange={(e) => setSickBalance(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ce-pw"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Initial Password
              </label>
              <input
                id="ce-pw"
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="h-10 px-4 rounded-md border border-[#D4D4CE] text-sm font-medium text-[#111113] hover:bg-[#F1F1EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50"
            >
              {saving ? "Creating..." : "Create Employee"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Modal */}
      <Modal
        open={Boolean(editing)}
        title={`Edit ${editing?.employee_id ?? ""}`}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <form onSubmit={handleUpdate} className="space-y-3.5">
            <div>
              <label
                htmlFor="ed-name"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Full Name
              </label>
              <input
                id="ed-name"
                type="text"
                value={editing.full_name || ""}
                onChange={(e) =>
                  setEditing({ ...editing, full_name: e.target.value })
                }
                className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ed-dept"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
                >
                  Department
                </label>
                <input
                  id="ed-dept"
                  type="text"
                  required
                  value={editing.department}
                  onChange={(e) =>
                    setEditing({ ...editing, department: e.target.value })
                  }
                  className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="ed-desig"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
                >
                  Designation
                </label>
                <input
                  id="ed-desig"
                  type="text"
                  required
                  value={editing.designation}
                  onChange={(e) =>
                    setEditing({ ...editing, designation: e.target.value })
                  }
                  className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ed-ann"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
                >
                  Annual Leave Balance
                </label>
                <input
                  id="ed-ann"
                  type="number"
                  min={0}
                  step="0.5"
                  value={editing.annual_leave_balance}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      annual_leave_balance: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="ed-sick"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
                >
                  Sick Leave Balance
                </label>
                <input
                  id="ed-sick"
                  type="number"
                  min={0}
                  step="0.5"
                  value={editing.sick_leave_balance}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      sick_leave_balance: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 rounded-md border border-[#D4D4CE] px-3 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-10 px-4 rounded-md border border-[#D4D4CE] text-sm font-medium text-[#111113] hover:bg-[#F1F1EE]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
