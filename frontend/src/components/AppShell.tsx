"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  CalendarClock,
  CheckSquare,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Shield,
  ShieldAlert,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { StatusBadge } from "@/components/ui";
import type { UserRole } from "@/types/api";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
  section: "Workspace" | "HR Operations" | "Governance";
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, section: "Workspace" },
  { label: "AI Assistant", href: "/assistant", icon: Bot, section: "Workspace" },
  { label: "Leave", href: "/leave", icon: CalendarClock, section: "Workspace" },
  { label: "Policy Library", href: "/policies", icon: FileText, section: "Workspace" },
  { label: "Support Desk", href: "/support", icon: LifeBuoy, section: "Workspace" },
  { label: "My Profile", href: "/profile", icon: UserIcon, section: "Workspace" },
  {
    label: "Employee Directory",
    href: "/hr/employees",
    icon: Users,
    roles: ["HR", "ADMIN"],
    section: "HR Operations",
  },
  {
    label: "Approvals & Tickets",
    href: "/hr/approvals",
    icon: CheckSquare,
    roles: ["HR", "ADMIN"],
    section: "HR Operations",
  },
  {
    label: "Security & Admin",
    href: "/admin",
    icon: ShieldAlert,
    roles: ["ADMIN"],
    section: "Governance",
  },
];

export function AppShell({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}) {
  const { user, employee, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5]">
        <div className="flex items-center gap-3 rounded-lg border border-[#E4E4DF] bg-white px-5 py-3.5 text-sm text-[#52525B]">
          <Shield className="h-4 w-4 text-[#1E3A8A] animate-pulse" aria-hidden="true" />
          <span>Verifying session with HireGuard...</span>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] p-6">
        <div className="max-w-md w-full rounded-lg border border-[#FECACA] bg-white p-6">
          <div className="flex items-center gap-2 text-[#991B1B] font-semibold text-base">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>Access Restricted</span>
          </div>
          <p className="mt-2 text-sm text-[#52525B]">
            Your role (<span className="font-mono-tabular font-medium">{user.role}</span>)
            is not authorized to open this workspace section.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex items-center justify-center rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554]"
          >
            Return to Overview
          </Link>
        </div>
      </div>
    );
  }

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user.role)
  );
  const sections: NavItem["section"][] = [
    "Workspace",
    "HR Operations",
    "Governance",
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-[#E4E4DF]">
      <div>
        <div className="h-14 flex items-center justify-between px-4 border-b border-[#E4E4DF]">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-md bg-[#1E3A8A] flex items-center justify-center text-white">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#111113] leading-none">
                HireGuard AI
              </div>
              <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#71717A] mt-0.5">
                NexaWorks HR
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-md text-[#52525B] hover:bg-[#F1F1EE]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="p-3 space-y-5" aria-label="Primary Navigation">
          {sections.map((section) => {
            const items = visibleItems.filter((i) => i.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section}>
                <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#71717A] font-mono-tabular">
                  {section}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      pathname === item.href ||
                      (item.href !== "/dashboard" &&
                        pathname.startsWith(item.href + "/"));
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileNavOpen(false)}
                          className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
                            active
                              ? "bg-[#EFF6FF] text-[#1E3A8A] border border-[#BFDBFE]"
                              : "text-[#52525B] border border-transparent hover:bg-[#F7F7F5] hover:text-[#111113]"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-[#E4E4DF] bg-[#FAFAF8]">
        <div className="rounded-md border border-[#E4E4DF] bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111113] truncate">
              {user.name}
            </span>
            <StatusBadge label={user.role} />
          </div>
          <p className="mt-1 text-xs text-[#52525B] truncate">{user.email}</p>
          {employee && (
            <p className="mt-1 text-[11px] font-mono-tabular text-[#71717A]">
              {employee.employee_id} · {employee.department}
            </p>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F1F1EE] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F7F5]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E4E4DF] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-md border border-[#E4E4DF] text-[#111113] hover:bg-[#F7F7F5]"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#52525B]">
              <span className="inline-block h-2 w-2 rounded-full bg-[#059669]" aria-hidden="true" />
              <span>Cloak Policy Gateway Active</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/assistant"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F7F7F5] transition-colors"
            >
              <Bot className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
              <span>Ask HR Agent</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
