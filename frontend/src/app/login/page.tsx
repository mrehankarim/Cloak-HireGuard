"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Shield, Terminal } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AlertBanner } from "@/components/ui";
import { ApiError } from "@/lib/api";

const DEMO_ACCOUNTS = [
  {
    label: "Admin",
    email: "admin@nexaworks.com",
    password: "AdminPassword123!",
    note: "Users, Cloak policies, audit logs",
  },
  {
    label: "HR Manager",
    email: "hr@nexaworks.com",
    password: "HrPassword123!",
    note: "Directory, leave approvals, policy PDFs",
  },
  {
    label: "Employee (Ali)",
    email: "ali@nexaworks.com",
    password: "EmployeePassword123!",
    note: "Self-service, AI RAG, scoped access",
  },
  {
    label: "Employee (Sara)",
    email: "sara@nexaworks.com",
    password: "EmployeePassword123!",
    note: "Cross-account isolation check",
  },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F7F5]">
      <section className="lg:col-span-5 bg-[#111113] text-white p-8 sm:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#27272A]">
        <div>
          <div className="inline-flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-md bg-[#1E3A8A] flex items-center justify-center text-white">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight leading-none">
                HireGuard AI
              </p>
              <p className="text-[11px] font-mono-tabular text-[#A1A1AA] mt-0.5">
                NexaWorks Technologies (Pvt.) Ltd.
              </p>
            </div>
          </div>

          <div className="mt-10">
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.1em] text-[#93C5FD]">
              Security-Enforced Agentic HRMS
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight leading-snug">
              Role-bound HR workflows with centralized Cloak enforcement.
            </h1>
            <p className="mt-3 text-sm text-[#A1A1AA] leading-relaxed">
              Every policy retrieval and LangGraph tool invocation passes through
              an independent authorization gateway bound strictly to your backend
              identity.
            </p>
          </div>

          <div className="mt-8 rounded-lg border border-[#27272A] bg-[#18181B] p-4 space-y-2.5 text-xs font-mono-tabular">
            <div className="flex items-center justify-between text-[#D4D4D8] pb-2 border-b border-[#27272A]">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" />
                Cloak Enforcement Matrix
              </span>
              <span className="text-[#34D399]">ACTIVE</span>
            </div>
            <div className="flex justify-between text-[#A1A1AA]">
              <span>vector.rag.filter</span>
              <span className="text-[#E4E4E7]">allowed_roles + is_active</span>
            </div>
            <div className="flex justify-between text-[#A1A1AA]">
              <span>agent.leave.approve</span>
              <span className="text-[#FBBF24]">REQUIRE_APPROVAL</span>
            </div>
            <div className="flex justify-between text-[#A1A1AA]">
              <span>audit.trail</span>
              <span className="text-[#E4E4E7]">immutable append-only</span>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#27272A]">
          <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#A1A1AA] mb-3">
            Seeded Demo Accounts (Click to Fill)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => {
                  setEmail(acct.email);
                  setPassword(acct.password);
                  setError(null);
                }}
                className="text-left rounded-md border border-[#27272A] bg-[#18181B] px-3 py-2 hover:border-[#3F3F46] hover:bg-[#27272A] transition-colors"
              >
                <div className="text-xs font-semibold text-white">{acct.label}</div>
                <div className="text-[11px] text-[#A1A1AA] truncate">{acct.note}</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md rounded-lg border border-[#E4E4DF] bg-white p-7 sm:p-8">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-wider text-[#1E3A8A] mb-1">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Authenticated Access</span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[#111113]">
              Sign in to HireGuard
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Enter your corporate credentials to access your role workspace.
            </p>
          </div>

          {error && (
            <div className="mb-5">
              <AlertBanner
                variant="error"
                message={error}
                onDismiss={() => setError(null)}
              />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
              >
                Work Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@nexaworks.com"
                className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3.5 text-sm text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white pl-3.5 pr-11 text-sm text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded text-[#71717A] hover:text-[#111113]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-md bg-[#1E3A8A] px-4 text-sm font-semibold text-white hover:bg-[#172554] disabled:opacity-60 transition-colors"
            >
              {submitting ? "Authenticating..." : "Sign in"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E4E4DF] flex items-center justify-between gap-2 text-xs text-[#52525B]">
            <span>Accounts are provisioned by the single System Administrator.</span>
            <Link href="/" className="font-semibold text-[#1E3A8A] hover:underline shrink-0">
              Back to Home
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
