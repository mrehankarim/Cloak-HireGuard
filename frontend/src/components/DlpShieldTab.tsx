"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { AlertBanner, Panel, StatusBadge } from "@/components/ui";
import { ApiError, adminApi } from "@/lib/api";
import type { DlpOverviewOut, UserRole } from "@/types/api";

const ALL_ROLES: UserRole[] = ["EMPLOYEE", "HR", "ADMIN"];

export function DlpShieldTab({
  onAuditChanged,
}: {
  onAuditChanged?: () => Promise<void> | void;
}) {
  const [overview, setOverview] = useState<DlpOverviewOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [tokenValue, setTokenValue] = useState("");
  const [allowedRoles, setAllowedRoles] = useState<UserRole[]>(["HR", "ADMIN"]);
  const [submitting, setSubmitting] = useState(false);

  const reloadOverview = useCallback(async () => {
    try {
      const data = await adminApi.dlpOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load Output DLP shield");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    adminApi
      .dlpOverview()
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Failed to load Output DLP shield");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function toggleRole(role: UserRole) {
    setAllowedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  async function handleCreateCanary(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !tokenValue.trim() || submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await adminApi.createDlpCanary({
        label: label.trim(),
        token_value: tokenValue.trim(),
        allowed_roles: allowedRoles,
      });
      setLabel("");
      setTokenValue("");
      setSuccess("Registered new DLP Canary Token.");
      await reloadOverview();
      await onAuditChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create canary token");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleCanary(id: string) {
    setError(null);
    setSuccess(null);
    try {
      await adminApi.toggleDlpCanary(id);
      await reloadOverview();
      await onAuditChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not toggle canary token");
    }
  }

  async function handleDeleteCanary(id: string) {
    setError(null);
    setSuccess(null);
    try {
      await adminApi.deleteDlpCanary(id);
      setSuccess("Removed Canary Token.");
      await reloadOverview();
      await onAuditChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete canary token");
    }
  }

  const stats = overview?.stats;

  return (
    <div className="space-y-5">
      {error && (
        <AlertBanner variant="error" message={error} onDismiss={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {/* DLP Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            System Prompt Canary
          </p>
          <p className="mt-1 text-sm font-semibold font-mono-tabular text-[#1E3A8A]">
            {overview ? overview.system_canary_masked : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            HMAC-SHA256 + Base64 leak scan
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            Active Canary Traps
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono-tabular text-[#111113]">
            {stats ? stats.active_canaries : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            {stats ? `${stats.canary_triggers} leaks blocked` : "Loading..."}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            Output Redactions
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono-tabular text-[#92400E]">
            {stats ? stats.output_redactions : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            Cross-user PII, API keys, JWTs
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            Inbound Secret Scrubs
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono-tabular text-[#991B1B]">
            {stats ? stats.inbound_scrubs : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            Scrubbed before LLM / DB storage
          </p>
        </Panel>
      </div>

      {/* Register Canary Token */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4DF] bg-[#FAFAF8] flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#111113]">
              Register DLP Canary Token
            </h2>
            <p className="text-xs text-[#52525B]">
              Plant confidential tokens inside restricted PDFs or prompts. If an unauthorized role ever receives the token (raw or Base64-encoded) in chat replies or citations, Cloak Output DLP blocks the response.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateCanary} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="canary-label"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Canary Label
              </label>
              <input
                id="canary-label"
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Executive Bonus Pool Canary"
                className="w-full h-10 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="canary-token"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1"
              >
                Watched Token / Secret Marker
              </label>
              <input
                id="canary-token"
                type="text"
                required
                minLength={4}
                value={tokenValue}
                onChange={(e) => setTokenValue(e.target.value)}
                placeholder="e.g. NXW-CANARY-904"
                className="w-full h-10 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
                Roles permitted to see token (none = trap for ALL roles):
              </span>
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-[#111113] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={allowedRoles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="rounded border-[#D4D4CE]"
                  />
                  <span>{role}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-md bg-[#1E3A8A] text-xs font-semibold text-white hover:bg-[#172554] disabled:opacity-50 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? "Adding..." : "Add Canary Token"}</span>
            </button>
          </div>
        </form>
      </Panel>

      {/* Canary Registry Table */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4DF] bg-[#FAFAF8] flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#111113]">
            Watched Canary Tokens ({overview?.canaries.length ?? 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
              <tr>
                <th className="px-5 py-3 font-medium">Label</th>
                <th className="px-5 py-3 font-medium">Preview</th>
                <th className="px-5 py-3 font-medium">Permitted Roles</th>
                <th className="px-5 py-3 font-medium">Triggers</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4DF]">
              {(overview?.canaries ?? []).map((c) => (
                <tr key={c.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-5 py-3 text-xs font-semibold text-[#111113]">
                    {c.label}
                  </td>
                  <td className="px-5 py-3 font-mono-tabular text-xs text-[#52525B]">
                    {c.token_preview}
                  </td>
                  <td className="px-5 py-3">
                    {c.allowed_roles.length === 0 ? (
                      <StatusBadge label="ALL ROLES BLOCKED" tone="deny" />
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {c.allowed_roles.map((r) => (
                          <StatusBadge key={r} label={r} />
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3 font-mono-tabular text-xs text-[#111113]">
                    {c.trigger_count}
                  </td>
                  <td className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleCanary(c.id)}
                      className="hover:opacity-80"
                    >
                      <StatusBadge
                        label={c.is_active ? "ACTIVE" : "INACTIVE"}
                        tone={c.is_active ? "allow" : "neutral"}
                      />
                    </button>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDeleteCanary(c.id)}
                      aria-label={`Delete ${c.label}`}
                      className="inline-flex items-center gap-1 rounded border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && (overview?.canaries.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-xs text-[#71717A]">
                    No custom canary tokens registered yet. The HMAC-SHA256 system prompt canary is active automatically.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Recent DLP Interceptions */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4DF] bg-[#FAFAF8]">
          <h2 className="text-sm font-semibold text-[#111113]">
            Recent Cloak DLP Interceptions ({overview?.recent_events.length ?? 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Decision</th>
                <th className="px-4 py-3 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4DF]">
              {(overview?.recent_events ?? []).map((ev) => (
                <tr key={ev.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#71717A] whitespace-nowrap">
                    {new Date(ev.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-xs text-[#111113]">
                    {ev.user_role}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-xs text-[#111113]">
                    {ev.action || "cloak_dlp"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={ev.decision} />
                  </td>
                  <td className="px-4 py-3 text-xs text-[#52525B]">
                    {ev.reason || "—"}
                  </td>
                </tr>
              ))}
              {!loading && (overview?.recent_events.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-xs text-[#71717A]">
                    No DLP interceptions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
