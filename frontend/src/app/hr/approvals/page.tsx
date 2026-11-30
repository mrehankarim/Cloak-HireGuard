"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, CheckSquare, LifeBuoy, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertBanner,
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/ui";
import { ApiError, leaveApi, supportApi } from "@/lib/api";
import type {
  LeaveRequestOut,
  LeaveStatus,
  SupportRequestOut,
  SupportStatus,
} from "@/types/api";

export default function HrApprovalsPage() {
  const [tab, setTab] = useState<"leave" | "support">("leave");
  const [leaveFilter, setLeaveFilter] = useState<LeaveStatus | "ALL">("PENDING");
  const [leaves, setLeaves] = useState<LeaveRequestOut[]>([]);
  const [tickets, setTickets] = useState<SupportRequestOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [reviewingTicket, setReviewingTicket] = useState<SupportRequestOut | null>(null);
  const [ticketStatus, setTicketStatus] = useState<SupportStatus>("RESOLVED");
  const [ticketResponse, setTicketResponse] = useState("");
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [l, t] = await Promise.all([
        leaveApi.hrList(leaveFilter === "ALL" ? undefined : leaveFilter),
        supportApi.hrList(),
      ]);
      setLeaves(l);
      setTickets(t);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load HR queue");
    } finally {
      setLoading(false);
    }
  }, [leaveFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleLeaveDecision(id: string, action: "approve" | "reject") {
    setError(null);
    setSuccess(null);
    try {
      if (action === "approve") {
        await leaveApi.hrApprove(id);
        setSuccess("Leave request approved and employee leave balance updated.");
      } else {
        await leaveApi.hrReject(id);
        setSuccess("Leave request rejected.");
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    }
  }

  async function handleTicketSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewingTicket) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await supportApi.hrRespond(reviewingTicket.id, {
        status: ticketStatus,
        hr_response: ticketResponse,
      });
      setSuccess("Support ticket updated.");
      setReviewingTicket(null);
      setTicketResponse("");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell allowedRoles={["HR", "ADMIN"]}>
      <PageHeader
        eyebrow="Human Approval Queue"
        title="HR Approvals & Support Queue"
        description="Explicit human HR decisions required for leave requests and employee support tickets. AI agents cannot approve leave autonomously."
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

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="inline-flex rounded-md border border-[#E4E4DF] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("leave")}
            className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
              tab === "leave"
                ? "bg-[#1E3A8A] text-white"
                : "text-[#52525B] hover:text-[#111113]"
            }`}
          >
            Leave Requests ({leaves.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("support")}
            className={`px-3.5 py-1.5 rounded text-xs font-semibold transition-colors ${
              tab === "support"
                ? "bg-[#1E3A8A] text-white"
                : "text-[#52525B] hover:text-[#111113]"
            }`}
          >
            Support Requests ({tickets.length})
          </button>
        </div>

        {tab === "leave" && (
          <div className="flex items-center gap-2">
            <label htmlFor="leave-filter" className="text-xs font-medium text-[#52525B]">
              Filter:
            </label>
            <select
              id="leave-filter"
              value={leaveFilter}
              onChange={(e) => setLeaveFilter(e.target.value as LeaveStatus | "ALL")}
              className="h-9 rounded-md border border-[#D4D4CE] bg-white px-2.5 text-xs font-medium text-[#111113]"
            >
              <option value="PENDING">Pending Only</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="ALL">All Statuses</option>
            </select>
          </div>
        )}
      </div>

      {tab === "leave" ? (
        leaves.length === 0 && !loading ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
            title="No leave requests in this view"
            description="Switch the filter to view approved or rejected requests."
          />
        ) : (
          <Panel className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Employee</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">Dates (Days)</th>
                    <th className="px-5 py-3 font-medium">Reason</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4DF]">
                  {leaves.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-5 py-3.5 font-mono-tabular text-xs font-semibold text-[#111113]">
                        {r.employee_id}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-[#111113]">
                        {r.leave_type}
                      </td>
                      <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#52525B]">
                        {r.start_date} → {r.end_date} ({r.days}d)
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#52525B] max-w-xs">
                        {r.reason}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge label={r.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {r.status === "PENDING" ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleLeaveDecision(r.id, "approve")}
                              className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#065F46] hover:bg-[#D1FAE5]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleLeaveDecision(r.id, "reject")}
                              className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#71717A]">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )
      ) : tickets.length === 0 && !loading ? (
        <EmptyState
          icon={<LifeBuoy className="h-5 w-5" aria-hidden="true" />}
          title="No employee support requests"
          description="Submitted employee helpdesk requests will appear here for HR triage."
        />
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <Panel key={t.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-xs font-semibold text-[#1E3A8A]">
                    {t.employee_id}
                  </span>
                  <span className="text-sm font-semibold text-[#111113]">
                    {t.category}
                  </span>
                  <StatusBadge label={t.status} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReviewingTicket(t);
                    setTicketStatus(t.status === "OPEN" ? "RESOLVED" : t.status);
                    setTicketResponse(t.hr_response || "");
                  }}
                  className="rounded-md border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F1F1EE]"
                >
                  Respond / Update
                </button>
              </div>
              <p className="mt-2 text-sm text-[#52525B]">{t.description}</p>
              {t.hr_response && (
                <p className="mt-2 text-xs text-[#111113] rounded bg-[#FAFAF8] border border-[#E4E4DF] p-2.5">
                  <strong className="font-mono-tabular">HR Response:</strong>{" "}
                  {t.hr_response}
                </p>
              )}
            </Panel>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(reviewingTicket)}
        title="Respond to Support Request"
        onClose={() => setReviewingTicket(null)}
      >
        <form onSubmit={handleTicketSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="sr-status"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Ticket Status
            </label>
            <select
              id="sr-status"
              value={ticketStatus}
              onChange={(e) => setTicketStatus(e.target.value as SupportStatus)}
              className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm"
            >
              <option value="OPEN">OPEN</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="sr-reply"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              HR Response
            </label>
            <textarea
              id="sr-reply"
              rows={4}
              value={ticketResponse}
              onChange={(e) => setTicketResponse(e.target.value)}
              placeholder="Write response to employee..."
              className="w-full rounded-md border border-[#D4D4CE] bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviewingTicket(null)}
              className="h-10 px-4 rounded-md border border-[#D4D4CE] text-sm font-medium text-[#111113] hover:bg-[#F1F1EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Response"}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
