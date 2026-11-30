"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  CalendarClock,
  CheckSquare,
  FileText,
  LifeBuoy,
  Plus,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, StatusBadge } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import {
  adminApi,
  documentsApi,
  employeesApi,
  leaveApi,
  supportApi,
} from "@/lib/api";
import type {
  AuditLogOut,
  DocumentOut,
  EmployeeOut,
  LeaveBalanceOut,
  LeaveRequestOut,
  LeaveStatus,
  SupportRequestOut,
} from "@/types/api";

const QUICK_CHIPS = [
  "Check my leave balance",
  "Show my profile",
  "What is our code of conduct?",
  "Show employee record EMP-003",
];

function UtilizationBar({
  label,
  remaining,
  total,
  barColor,
}: {
  label: string;
  remaining: number;
  total: number;
  barColor: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round((remaining / total) * 100)));
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="font-medium text-[#52525B]">{label}</span>
        <span className="font-mono-tabular font-semibold text-[#111113]">
          {remaining} / {total} days ({pct}%)
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-[#F1F1EE] overflow-hidden border border-[#E4E4DF]">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, employee } = useAuth();
  const router = useRouter();
  const [quickPrompt, setQuickPrompt] = useState("");
  const [balance, setBalance] = useState<LeaveBalanceOut | null>(null);
  const [myLeaves, setMyLeaves] = useState<LeaveRequestOut[]>([]);
  const [leaveTab, setLeaveTab] = useState<LeaveStatus | "ALL">("ALL");
  const [myTickets, setMyTickets] = useState<SupportRequestOut[]>([]);
  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [hrAllLeaves, setHrAllLeaves] = useState<LeaveRequestOut[]>([]);
  const [hrEmployees, setHrEmployees] = useState<EmployeeOut[]>([]);
  const [hrTickets, setHrTickets] = useState<SupportRequestOut[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogOut[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const docsPromise = documentsApi.list().catch(() => []);
        const balancePromise = employee
          ? leaveApi.balance().catch(() => null)
          : Promise.resolve(null);
        const myLeavesPromise = employee
          ? leaveApi.myRequests().catch(() => [])
          : Promise.resolve([]);
        const myTicketsPromise = employee
          ? supportApi.myList().catch(() => [])
          : Promise.resolve([]);

        const isHrOrAdmin = user?.role === "HR" || user?.role === "ADMIN";
        const hrLeavesPromise = isHrOrAdmin
          ? leaveApi.hrList().catch(() => [])
          : Promise.resolve([]);
        const hrEmpPromise = isHrOrAdmin
          ? employeesApi.list().catch(() => [])
          : Promise.resolve([]);
        const hrTicketsPromise = isHrOrAdmin
          ? supportApi.hrList().catch(() => [])
          : Promise.resolve([]);
        const auditPromise =
          user?.role === "ADMIN"
            ? adminApi.auditLogs({ limit: 25 }).catch(() => [])
            : Promise.resolve([]);

        const [d, b, ml, mt, hl, he, ht, al] = await Promise.all([
          docsPromise,
          balancePromise,
          myLeavesPromise,
          myTicketsPromise,
          hrLeavesPromise,
          hrEmpPromise,
          hrTicketsPromise,
          auditPromise,
        ]);

        if (!active) return;
        setDocs(d);
        setBalance(b);
        setMyLeaves(ml);
        setMyTickets(mt);
        setHrAllLeaves(hl);
        setHrEmployees(he);
        setHrTickets(ht);
        setAuditLogs(al);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [user, employee]);

  function launchAssistant(promptText?: string) {
    const q = (promptText ?? quickPrompt).trim();
    if (!q) {
      router.push("/assistant");
      return;
    }
    router.push(`/assistant?q=${encodeURIComponent(q)}`);
  }

  const isHrOrAdmin = user?.role === "HR" || user?.role === "ADMIN";
  const annualRemaining =
    balance?.annual_leave_balance ?? employee?.annual_leave_balance ?? 0;
  const sickRemaining =
    balance?.sick_leave_balance ?? employee?.sick_leave_balance ?? 0;

  const hrPendingLeaves = hrAllLeaves.filter((l) => l.status === "PENDING");
  const hrApprovedLeaves = hrAllLeaves.filter((l) => l.status === "APPROVED");
  const hrRejectedLeaves = hrAllLeaves.filter((l) => l.status === "REJECTED");

  const openTickets = hrTickets.filter((t) => t.status === "OPEN").length;
  const resolvedTickets = hrTickets.filter(
    (t) => t.status === "RESOLVED" || t.status === "CLOSED"
  ).length;

  const filteredMyLeaves =
    leaveTab === "ALL"
      ? myLeaves
      : myLeaves.filter((l) => l.status === leaveTab);

  const auditCounts = {
    ALLOWED: auditLogs.filter((a) => a.decision === "ALLOWED").length,
    DENIED: auditLogs.filter((a) => a.decision === "DENIED").length,
    FLAGGED: auditLogs.filter((a) => a.decision === "FLAGGED").length,
    REQUIRE_APPROVAL: auditLogs.filter((a) => a.decision === "REQUIRE_APPROVAL")
      .length,
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow={`${user?.role ?? ""} Workspace`}
        title={`Welcome back, ${user?.name ?? ""}`}
        description={
          employee
            ? `${employee.designation} · ${employee.department} (${employee.employee_id})`
            : "System-level governance, Cloak policy enforcement, and audit oversight."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {employee && (
              <Link
                href="/leave"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#111113] hover:bg-[#F1F1EE] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Request Leave</span>
              </Link>
            )}
            {isHrOrAdmin && (
              <Link
                href="/policies"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#111113] hover:bg-[#F1F1EE] transition-colors"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Policy</span>
              </Link>
            )}
            <Link
              href="/assistant"
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172554] transition-colors"
            >
              <Bot className="h-4 w-4" aria-hidden="true" />
              <span>Open AI Assistant</span>
            </Link>
          </div>
        }
      />

      {/* AI Command Bar + Quick Chips */}
      <Panel className="p-4 sm:p-5 mb-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            launchAssistant();
          }}
          className="flex flex-col sm:flex-row gap-3 sm:items-center"
        >
          <div className="flex-1">
            <label htmlFor="quick-ai-ask" className="sr-only">
              Ask HireGuard AI Assistant
            </label>
            <input
              id="quick-ai-ask"
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask about HR policies, check leave balances, or submit a request via Cloak..."
              className="w-full h-11 rounded-md border border-[#D4D4CE] bg-[#FAFAF8] px-3.5 text-sm text-[#111113] placeholder:text-[#71717A] focus:bg-white focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-11 inline-flex items-center justify-center gap-2 rounded-md bg-[#111113] px-5 text-sm font-semibold text-white hover:bg-[#27272A] transition-colors shrink-0"
          >
            <span>Ask Agent</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#71717A]">
            Quick Prompts:
          </span>
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => launchAssistant(chip)}
              className="rounded border border-[#E4E4DF] bg-[#FAFAF8] px-2.5 py-1 text-xs text-[#52525B] hover:border-[#1E3A8A] hover:text-[#1E3A8A] hover:bg-[#EFF6FF] transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>
      </Panel>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {employee ? (
          <>
            <Panel className="p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
                <span>Annual Leave</span>
                <CalendarClock className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
                {loading ? "—" : annualRemaining}
                <span className="ml-1.5 text-xs font-normal text-[#71717A]">days left</span>
              </p>
              <Link
                href="/leave"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                Manage leave <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </Panel>

            <Panel className="p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
                <span>Sick Leave</span>
                <CalendarClock className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
                {loading ? "—" : sickRemaining}
                <span className="ml-1.5 text-xs font-normal text-[#71717A]">days left</span>
              </p>
              <p className="mt-3 text-xs text-[#71717A] font-mono-tabular">
                {myLeaves.filter((l) => l.status === "PENDING").length} pending review
              </p>
            </Panel>
          </>
        ) : (
          <>
            <Panel className="p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
                <span>Active Workforce</span>
                <Users className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
                {loading
                  ? "—"
                  : hrEmployees.filter((e) => e.employment_status === "ACTIVE").length}
                <span className="ml-1.5 text-xs font-normal text-[#71717A]">
                  / {hrEmployees.length} total
                </span>
              </p>
              <Link
                href="/hr/employees"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                Open directory <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </Panel>

            <Panel className="p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
                <span>Security Audit Events</span>
                <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
                {loading ? "—" : auditLogs.length}
                <span className="ml-1.5 text-xs font-normal text-[#71717A]">recent</span>
              </p>
              <Link
                href="/admin"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                Inspect audit logs <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </Panel>
          </>
        )}

        <Panel className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
            <span>Authorized Policies</span>
            <FileText className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
            {loading ? "—" : docs.length}
            <span className="ml-1.5 text-xs font-normal text-[#71717A]">
              ({docs.reduce((sum, d) => sum + d.chunk_count, 0)} chunks)
            </span>
          </p>
          <Link
            href="/policies"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
          >
            Policy library <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </Panel>

        {isHrOrAdmin ? (
          <Panel className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
              <span>Pending HR Queue</span>
              <CheckSquare className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
              {loading ? "—" : hrPendingLeaves.length}
              <span className="ml-1.5 text-xs font-normal text-[#71717A]">
                leave · {openTickets} open tickets
              </span>
            </p>
            <Link
              href="/hr/approvals"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              Review approvals <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </Panel>
        ) : (
          <Panel className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
              <span>Support Tickets</span>
              <LifeBuoy className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight font-mono-tabular text-[#111113]">
              {loading ? "—" : myTickets.length}
              <span className="ml-1.5 text-xs font-normal text-[#71717A]">
                ({myTickets.filter((t) => t.status === "OPEN").length} open)
              </span>
            </p>
            <Link
              href="/support"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              Open support desk <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </Panel>
        )}
      </div>

      {/* Role-Specific Operational Pulse & Utilization Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        {employee && (
          <Panel className="lg:col-span-6 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
              <h2 className="text-sm font-semibold text-[#111113]">
                Leave Balance Utilization
              </h2>
              <span className="text-[11px] font-mono-tabular text-[#71717A]">
                {employee.employee_id}
              </span>
            </div>
            <UtilizationBar
              label="Annual Leave Quota"
              remaining={annualRemaining}
              total={Math.max(20, annualRemaining)}
              barColor="bg-[#1E3A8A]"
            />
            <UtilizationBar
              label="Sick Leave Quota"
              remaining={sickRemaining}
              total={Math.max(10, sickRemaining)}
              barColor="bg-[#059669]"
            />
          </Panel>
        )}

        {isHrOrAdmin && (
          <Panel className={`${employee ? "lg:col-span-6" : "lg:col-span-6"} p-5 space-y-4`}>
            <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
              <h2 className="text-sm font-semibold text-[#111113]">
                HR Operations Breakdown
              </h2>
              <Link
                href="/hr/approvals"
                className="text-xs font-medium text-[#1E3A8A] hover:underline"
              >
                Open Queue
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3">
                <p className="text-[11px] font-mono-tabular uppercase text-[#92400E]">
                  Pending
                </p>
                <p className="mt-1 text-xl font-semibold font-mono-tabular text-[#92400E]">
                  {hrPendingLeaves.length}
                </p>
              </div>
              <div className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                <p className="text-[11px] font-mono-tabular uppercase text-[#065F46]">
                  Approved
                </p>
                <p className="mt-1 text-xl font-semibold font-mono-tabular text-[#065F46]">
                  {hrApprovedLeaves.length}
                </p>
              </div>
              <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3">
                <p className="text-[11px] font-mono-tabular uppercase text-[#991B1B]">
                  Rejected
                </p>
                <p className="mt-1 text-xl font-semibold font-mono-tabular text-[#991B1B]">
                  {hrRejectedLeaves.length}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#52525B] pt-1">
              <span>Support Desk Resolution</span>
              <span className="font-mono-tabular font-semibold text-[#111113]">
                {resolvedTickets} resolved / {hrTickets.length} total tickets
              </span>
            </div>
          </Panel>
        )}

        {user?.role === "ADMIN" && (
          <Panel className="lg:col-span-6 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
              <h2 className="text-sm font-semibold text-[#111113]">
                Cloak Security Posture (Last 25 Events)
              </h2>
              <Link
                href="/admin"
                className="text-xs font-medium text-[#1E3A8A] hover:underline"
              >
                Governance Console
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-2.5">
                <p className="text-[10px] font-mono-tabular uppercase text-[#065F46]">
                  Allowed
                </p>
                <p className="mt-1 text-lg font-semibold font-mono-tabular text-[#065F46]">
                  {auditCounts.ALLOWED}
                </p>
              </div>
              <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5">
                <p className="text-[10px] font-mono-tabular uppercase text-[#991B1B]">
                  Denied
                </p>
                <p className="mt-1 text-lg font-semibold font-mono-tabular text-[#991B1B]">
                  {auditCounts.DENIED}
                </p>
              </div>
              <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5">
                <p className="text-[10px] font-mono-tabular uppercase text-[#991B1B]">
                  Flagged
                </p>
                <p className="mt-1 text-lg font-semibold font-mono-tabular text-[#991B1B]">
                  {auditCounts.FLAGGED}
                </p>
              </div>
              <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-2.5">
                <p className="text-[10px] font-mono-tabular uppercase text-[#92400E]">
                  Approval Gate
                </p>
                <p className="mt-1 text-lg font-semibold font-mono-tabular text-[#92400E]">
                  {auditCounts.REQUIRE_APPROVAL}
                </p>
              </div>
            </div>
          </Panel>
        )}

        {user?.role === "EMPLOYEE" && (
          <Panel className="lg:col-span-6 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
              <h2 className="text-sm font-semibold text-[#111113]">
                Workspace Quick Actions
              </h2>
              <StatusBadge label="SCOPED ACCESS" tone="cobalt" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <Link
                href="/leave"
                className="rounded-md border border-[#E4E4DF] bg-[#FAFAF8] p-3.5 hover:border-[#1E3A8A] hover:bg-[#EFF6FF] transition-colors"
              >
                <p className="text-xs font-semibold text-[#111113]">
                  Submit Leave Request
                </p>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  Apply for annual or sick leave
                </p>
              </Link>
              <Link
                href="/support"
                className="rounded-md border border-[#E4E4DF] bg-[#FAFAF8] p-3.5 hover:border-[#1E3A8A] hover:bg-[#EFF6FF] transition-colors"
              >
                <p className="text-xs font-semibold text-[#111113]">
                  Open HR Support Ticket
                </p>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  Payroll, benefits, or workplace help
                </p>
              </Link>
            </div>
          </Panel>
        )}
      </div>

      {/* Lower Two-Column Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel className="lg:col-span-7 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#E4E4DF]">
            <h2 className="text-sm font-semibold text-[#111113]">
              {employee ? "Recent Leave Requests" : "Recent Security Audit Events"}
            </h2>
            {employee ? (
              <div className="flex items-center gap-1">
                {(["ALL", "PENDING", "APPROVED"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLeaveTab(tab)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono-tabular font-medium transition-colors ${
                      leaveTab === tab
                        ? "bg-[#1E3A8A] text-white"
                        : "text-[#52525B] hover:bg-[#F1F1EE]"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            ) : (
              <Link
                href="/admin"
                className="text-xs font-medium text-[#1E3A8A] hover:underline"
              >
                View all
              </Link>
            )}
          </div>

          {employee ? (
            filteredMyLeaves.length === 0 ? (
              <div className="p-6 text-sm text-[#71717A]">
                No leave requests in this view.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Type</th>
                      <th className="px-5 py-2.5 font-medium">Dates</th>
                      <th className="px-5 py-2.5 font-medium">Days</th>
                      <th className="px-5 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4DF]">
                    {filteredMyLeaves.slice(0, 6).map((req) => (
                      <tr key={req.id} className="hover:bg-[#FAFAF8]">
                        <td className="px-5 py-3 font-medium text-[#111113]">
                          {req.leave_type}
                        </td>
                        <td className="px-5 py-3 font-mono-tabular text-xs text-[#52525B]">
                          {req.start_date} → {req.end_date}
                        </td>
                        <td className="px-5 py-3 font-mono-tabular text-xs text-[#52525B]">
                          {req.days}
                        </td>
                        <td className="px-5 py-3">
                          <StatusBadge label={req.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : auditLogs.length === 0 ? (
            <div className="p-6 text-sm text-[#71717A]">
              No audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Tool</th>
                    <th className="px-5 py-2.5 font-medium">Role</th>
                    <th className="px-5 py-2.5 font-medium">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4DF]">
                  {auditLogs.slice(0, 6).map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-5 py-3 font-mono-tabular text-xs text-[#111113]">
                        {log.tool_name}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#52525B]">
                        {log.user_role}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge label={log.decision} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-5 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E4DF]">
            <h2 className="text-sm font-semibold text-[#111113]">
              Accessible Policy Documents
            </h2>
            <Link
              href="/policies"
              className="text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              View Library
            </Link>
          </div>
          {docs.length === 0 ? (
            <div className="p-6 text-sm text-[#71717A]">
              No HR policy documents available for your role yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#E4E4DF]">
              {docs.slice(0, 5).map((doc) => (
                <li
                  key={doc.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAF8]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111113] truncate">
                      {doc.title}
                    </p>
                    <p className="text-xs text-[#71717A] font-mono-tabular truncate">
                      {doc.category} · {doc.chunk_count} chunks ·{" "}
                      {doc.allowed_roles.join(", ")}
                    </p>
                  </div>
                  <StatusBadge
                    label={doc.is_active ? doc.processing_status : "INACTIVE"}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
