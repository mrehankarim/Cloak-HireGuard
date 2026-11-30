"use client";

import React, { useState } from "react";
import { KeyRound, User as UserIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AlertBanner, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError, authApi } from "@/lib/api";

export default function ProfilePage() {
  const { user, employee } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    setSaving(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setSuccess("Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change password");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Personal Dossier"
        title="My Profile"
        description="Your authenticated identity and employment details."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#E4E4DF]">
            <div className="flex items-center gap-2.5">
              <UserIcon className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#111113]">
                Account & Employment Record
              </h2>
            </div>
            {user && <StatusBadge label={user.role} />}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                Full Name
              </dt>
              <dd className="mt-1 font-medium text-[#111113]">{user?.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                Email Address
              </dt>
              <dd className="mt-1 font-medium text-[#111113]">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                Account Status
              </dt>
              <dd className="mt-1">
                <StatusBadge label={user?.is_active ? "ACTIVE" : "INACTIVE"} />
              </dd>
            </div>
            {employee ? (
              <>
                <div>
                  <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                    Employee ID
                  </dt>
                  <dd className="mt-1 font-mono-tabular font-medium text-[#111113]">
                    {employee.employee_id}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                    Department
                  </dt>
                  <dd className="mt-1 font-medium text-[#111113]">
                    {employee.department}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                    Designation
                  </dt>
                  <dd className="mt-1 font-medium text-[#111113]">
                    {employee.designation}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                    Joining Date
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-[#111113]">
                    {employee.joining_date}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-mono-tabular uppercase text-[#71717A]">
                    Manager
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-[#111113]">
                    {employee.manager_id || "—"}
                  </dd>
                </div>
              </>
            ) : (
              <div className="sm:col-span-2 pt-2">
                <p className="text-xs text-[#71717A] rounded-md border border-[#E4E4DF] bg-[#FAFAF8] p-3">
                  No linked employee HR profile on this account. System administrators
                  manage access policies and audit logs without an employee dossier.
                </p>
              </div>
            )}
          </dl>
        </Panel>

        <Panel className="lg:col-span-5 p-6">
          <div className="flex items-center gap-2 pb-4 mb-5 border-b border-[#E4E4DF]">
            <KeyRound className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#111113]">
              Change Password
            </h2>
          </div>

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

          <form onSubmit={handlePasswordUpdate} className="space-y-4">
            <div>
              <label
                htmlFor="cur-pw"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
              >
                Current Password
              </label>
              <input
                id="cur-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
              />
            </div>
            <div>
              <label
                htmlFor="new-pw"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
              >
                New Password (8+ chars)
              </label>
              <input
                id="new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-md bg-[#111113] text-sm font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
            >
              {saving ? "Updating..." : "Update Password"}
            </button>
          </form>
        </Panel>
      </div>
    </AppShell>
  );
}
