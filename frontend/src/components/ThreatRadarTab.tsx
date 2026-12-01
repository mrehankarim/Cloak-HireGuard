"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, Lock, Radar, RefreshCw, RotateCcw, ShieldAlert, Unlock } from "lucide-react";
import { AlertBanner, Panel, StatusBadge } from "@/components/ui";
import { ApiError, adminApi } from "@/lib/api";
import type { ThreatRadarOverviewOut, ThreatUserStatusOut } from "@/types/api";

function riskTone(level: string): "allow" | "warn" | "deny" {
  if (level === "HIGH") return "deny";
  if (level === "ELEVATED") return "warn";
  return "allow";
}

function scoreBarColor(level: string): string {
  if (level === "HIGH") return "bg-[#DC2626]";
  if (level === "ELEVATED") return "bg-[#D97706]";
  return "bg-[#059669]";
}

export function ThreatRadarTab({
  onAuditChanged,
}: {
  onAuditChanged?: () => Promise<void> | void;
}) {
  const [overview, setOverview] = useState<ThreatRadarOverviewOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const reloadOverview = useCallback(async () => {
    try {
      const data = await adminApi.threatRadarOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load Cloak Threat Radar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    adminApi
      .threatRadarOverview()
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Failed to load Cloak Threat Radar");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleReset(user: ThreatUserStatusOut) {
    setError(null);
    setSuccess(null);
    setBusyUserId(user.user_id);
    try {
      await adminApi.resetUserThreat(user.user_id);
      setSuccess(`Cleared threat score and unlocked assistant access for ${user.email}.`);
      await reloadOverview();
      await onAuditChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reset threat score");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleLock(user: ThreatUserStatusOut) {
    setError(null);
    setSuccess(null);
    setBusyUserId(user.user_id);
    try {
      const nextLocked = !user.is_locked;
      await adminApi.lockUserAssistant(
        user.user_id,
        nextLocked,
        nextLocked ? "Locked by System Administrator via Cloak Threat Radar." : undefined
      );
      setSuccess(
        nextLocked
          ? `Locked AI assistant access for ${user.email}.`
          : `Unlocked AI assistant access for ${user.email}.`
      );
      await reloadOverview();
      await onAuditChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update lock status");
    } finally {
      setBusyUserId(null);
    }
  }

  const stats = overview?.stats;
  const totalWindowEvents = stats?.total_events_window ?? 0;
  const highThreshold = overview?.high_threshold ?? 100;

  const decisionRows = [
    {
      label: "ALLOWED",
      count: stats?.allowed_count ?? 0,
      bar: "bg-[#059669]",
      tone: "allow" as const,
    },
    {
      label: "DENIED",
      count: stats?.denied_count ?? 0,
      bar: "bg-[#DC2626]",
      tone: "deny" as const,
    },
    {
      label: "FLAGGED",
      count: stats?.flagged_count ?? 0,
      bar: "bg-[#991B1B]",
      tone: "deny" as const,
    },
    {
      label: "REQUIRE_APPROVAL",
      count: stats?.require_approval_count ?? 0,
      bar: "bg-[#D97706]",
      tone: "warn" as const,
    },
  ];

  const maxSignalCount = Math.max(
    1,
    ...(overview?.signal_breakdown.map((s) => s.count) ?? [1])
  );

  return (
    <div className="space-y-5">
      {error && (
        <AlertBanner variant="error" message={error} onDismiss={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            High Risk / Locked
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono-tabular text-[#991B1B]">
            {stats ? stats.locked_users : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            {stats ? `${stats.high_risk_users} at HIGH tier` : "Loading..."}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            Elevated Watchlist
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono-tabular text-[#92400E]">
            {stats ? stats.elevated_users : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            Score {overview ? `${overview.elevated_threshold}–${overview.high_threshold - 1}` : "40–99"}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
            Blocked / Flagged ({overview?.activity_window_minutes ?? 60}m)
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono-tabular text-[#111113]">
            {stats ? stats.denied_count + stats.flagged_count : "—"}
          </p>
          <p className="mt-1 text-xs text-[#52525B]">
            {stats ? `${stats.denied_count} denied · ${stats.flagged_count} flagged` : "Loading..."}
          </p>
        </Panel>
        <Panel className="p-4 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-mono-tabular uppercase tracking-wide text-[#71717A]">
              Detection Window
            </p>
            <p className="mt-1 text-sm font-semibold font-mono-tabular text-[#1E3A8A]">
              {overview ? `${overview.rolling_window_minutes} min rolling` : "10 min rolling"}
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              Auto-throttle at {highThreshold}+ pts
            </p>
          </div>
          <button
            type="button"
            onClick={() => void reloadOverview()}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline self-start"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Refresh Radar</span>
          </button>
        </Panel>
      </div>

      {/* Decision Distribution + Attack Vector Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#111113]">
                Decision Distribution ({overview?.activity_window_minutes ?? 60}m)
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-[#71717A]">
              {totalWindowEvents} total events
            </span>
          </div>

          <div className="space-y-3">
            {decisionRows.map((row) => {
              const pct =
                totalWindowEvents > 0
                  ? Math.round((row.count / totalWindowEvents) * 100)
                  : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <StatusBadge label={row.label} tone={row.tone} />
                    <span className="font-mono-tabular font-semibold text-[#111113]">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F1F1EE] border border-[#E4E4DF] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.bar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
            <div className="flex items-center gap-2">
              <Radar className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#111113]">
                Hostile Signal Breakdown ({overview?.activity_window_minutes ?? 60}m)
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-[#71717A]">
              {overview?.signal_breakdown.length ?? 0} active vectors
            </span>
          </div>

          {!overview || overview.signal_breakdown.length === 0 ? (
            <p className="text-xs text-[#71717A] py-6 text-center border border-dashed border-[#D4D4CE] rounded-md bg-[#FAFAF8]">
              No hostile or anomalous signals detected in the current activity window.
            </p>
          ) : (
            <div className="space-y-3">
              {overview.signal_breakdown.map((sig) => {
                const pct = Math.max(8, Math.round((sig.count / maxSignalCount) * 100));
                return (
                  <div key={sig.signal} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#111113]">{sig.label}</span>
                      <span className="font-mono-tabular font-semibold text-[#991B1B]">
                        {sig.count} event{sig.count === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F1F1EE] border border-[#E4E4DF] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#DC2626]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      {/* Per-User Risk Watchlist */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4DF] bg-[#FAFAF8] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#111113]">
              User Risk Watchlist ({overview?.watchlist.length ?? 0})
            </h2>
          </div>
          <span className="text-xs text-[#52525B]">
            Clearing risk advances a sequence checkpoint without modifying immutable audit history.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
              <tr>
                <th className="px-5 py-3 font-medium">Account</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Risk Score</th>
                <th className="px-5 py-3 font-medium">Tier</th>
                <th className="px-5 py-3 font-medium">Assistant Gate</th>
                <th className="px-5 py-3 font-medium">Signals</th>
                <th className="px-5 py-3 font-medium text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4DF]">
              {(overview?.watchlist ?? []).map((u) => {
                const pct = Math.min(100, Math.round((u.score / highThreshold) * 100));
                const isAdmin = u.role === "ADMIN";
                const isBusy = busyUserId === u.user_id;
                return (
                  <tr
                    key={u.user_id}
                    className={u.is_locked ? "bg-[#FEF2F2]" : "hover:bg-[#FAFAF8]"}
                  >
                    <td className="px-5 py-3">
                      <p className="text-xs font-semibold text-[#111113]">{u.name}</p>
                      <p className="text-[11px] text-[#71717A]">
                        {u.email}
                        {u.employee_id ? ` · ${u.employee_id}` : ""}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge label={u.role} />
                    </td>
                    <td className="px-5 py-3 min-w-[140px]">
                      <div className="flex items-center justify-between text-xs font-mono-tabular mb-1">
                        <span className="font-semibold text-[#111113]">{u.score} pts</span>
                        <span className="text-[#71717A]">/ {highThreshold}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#F1F1EE] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${scoreBarColor(u.risk_level)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge label={u.risk_level} tone={riskTone(u.risk_level)} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge
                        label={u.is_locked ? "LOCKED" : "ACTIVE"}
                        tone={u.is_locked ? "deny" : "allow"}
                      />
                    </td>
                    <td className="px-5 py-3 font-mono-tabular text-xs text-[#52525B]">
                      {u.blocked_count === 0 ? (
                        "—"
                      ) : (
                        <span>
                          {u.blocked_count} hit{u.blocked_count === 1 ? "" : "s"}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {isAdmin ? (
                        <span className="text-[11px] font-mono-tabular text-[#71717A]">
                          Protected Admin
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          {(u.score > 0 || u.is_locked) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReset(u)}
                              className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#065F46] hover:bg-[#D1FAE5] disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>{u.is_locked ? "Unlock & Clear" : "Clear Risk"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleLock(u)}
                            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                              u.is_locked
                                ? "border-[#D4D4CE] bg-white text-[#111113] hover:bg-[#F1F1EE]"
                                : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]"
                            }`}
                          >
                            {u.is_locked ? (
                              <>
                                <Unlock className="h-3 w-3" aria-hidden="true" />
                                <span>Unlock</span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                <span>Lock</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && (overview?.watchlist.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-6 text-center text-xs text-[#71717A]">
                    No user accounts loaded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Recent Blocked / Flagged Feed */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4DF] bg-[#FAFAF8]">
          <h2 className="text-sm font-semibold text-[#111113]">
            Recent Hostile &amp; Denied Events ({overview?.recent_incidents.length ?? 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
              <tr>
                <th className="px-4 py-3 font-medium">Seq</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Signal / Tool</th>
                <th className="px-4 py-3 font-medium">Decision</th>
                <th className="px-4 py-3 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4DF]">
              {(overview?.recent_incidents ?? []).map((ev) => (
                <tr key={ev.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[#111113] whitespace-nowrap">
                    {ev.seq !== null ? `#${ev.seq}` : "—"}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#71717A] whitespace-nowrap">
                    {new Date(ev.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-[#111113]">{ev.user_name}</p>
                    <p className="font-mono-tabular text-[11px] text-[#71717A]">
                      {ev.user_role}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono-tabular text-[#111113]">
                    <div>{ev.signal}</div>
                    <div className="text-[11px] text-[#71717A]">{ev.tool_name}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={ev.decision} />
                  </td>
                  <td className="px-4 py-3 text-xs text-[#52525B] max-w-xs">
                    {ev.reason || "—"}
                  </td>
                </tr>
              ))}
              {!loading && (overview?.recent_incidents.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-xs text-[#71717A]">
                    No denied or flagged incidents in the recent activity window.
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
