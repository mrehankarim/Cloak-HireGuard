"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarClock, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertBanner,
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/ui";
import { ApiError, leaveApi } from "@/lib/api";
import type { LeaveBalanceOut, LeaveRequestOut, LeaveType } from "@/types/api";

export default function LeavePage() {
  const [balance, setBalance] = useState<LeaveBalanceOut | null>(null);
  const [requests, setRequests] = useState<LeaveRequestOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>("ANNUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bal, reqs] = await Promise.all([
        leaveApi.balance(),
        leaveApi.myRequests(),
      ]);
      setBalance(bal);
      setRequests(reqs);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No employee leave profile linked to this account."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await leaveApi.submit({
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason,
      });
      setSuccess("Leave request submitted as PENDING for HR approval.");
      setModalOpen(false);
      setStartDate("");
      setEndDate("");
      setReason("");
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit leave request");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Leave Ledger"
        title="Leave Management"
        description="Inspect your annual and sick leave balances and track HR approval status."
        actions={
          <button
            type="button"
            onClick={() => {
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Request Leave</span>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <Panel className="p-5">
          <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#71717A]">
            Annual Leave Remaining
          </p>
          <p className="mt-2 text-3xl font-semibold font-mono-tabular text-[#111113]">
            {loading ? "—" : balance?.annual_leave_balance ?? "0"}
            <span className="ml-1.5 text-sm font-normal text-[#52525B]">days</span>
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#71717A]">
            Sick Leave Remaining
          </p>
          <p className="mt-2 text-3xl font-semibold font-mono-tabular text-[#111113]">
            {loading ? "—" : balance?.sick_leave_balance ?? "0"}
            <span className="ml-1.5 text-sm font-normal text-[#52525B]">days</span>
          </p>
        </Panel>
      </div>

      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E4DF]">
          <h2 className="text-sm font-semibold text-[#111113]">
            My Leave Request History
          </h2>
        </div>
        {requests.length === 0 && !loading ? (
          <div className="p-6">
            <EmptyState
              icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
              title="No leave requests yet"
              description="Submit an annual or sick leave request to begin an HR approval workflow."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                <tr>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Start</th>
                  <th className="px-5 py-3 font-medium">End</th>
                  <th className="px-5 py-3 font-medium">Days</th>
                  <th className="px-5 py-3 font-medium">Reason</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">HR Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4DF]">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-5 py-3 font-medium text-[#111113]">
                      {r.leave_type}
                    </td>
                    <td className="px-5 py-3 font-mono-tabular text-xs text-[#52525B]">
                      {r.start_date}
                    </td>
                    <td className="px-5 py-3 font-mono-tabular text-xs text-[#52525B]">
                      {r.end_date}
                    </td>
                    <td className="px-5 py-3 font-mono-tabular text-xs text-[#111113]">
                      {r.days}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#52525B] max-w-xs">
                      {r.reason}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge label={r.status} />
                    </td>
                    <td className="px-5 py-3 text-xs text-[#71717A]">
                      {r.review_comment || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal
        open={modalOpen}
        title="Submit Leave Request"
        description="Leave balances are deducted only after HR approval."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="leave-type"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Leave Type
            </label>
            <select
              id="leave-type"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
            >
              <option value="ANNUAL">Annual Leave</option>
              <option value="SICK">Sick Leave</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="leave-start"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
              >
                Start Date
              </label>
              <input
                id="leave-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
              />
            </div>
            <div>
              <label
                htmlFor="leave-end"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
              >
                End Date
              </label>
              <input
                id="leave-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="leave-reason"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Reason
            </label>
            <textarea
              id="leave-reason"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly describe the reason for leave..."
              className="w-full rounded-md border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#111113]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 px-4 rounded-md border border-[#D4D4CE] text-sm font-medium text-[#111113] hover:bg-[#F1F1EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-4 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
