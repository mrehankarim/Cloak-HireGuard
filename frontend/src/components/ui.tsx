"use client";

import React, { useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type BadgeTone = "allow" | "warn" | "deny" | "neutral" | "cobalt";

const TONE_CLASSES: Record<BadgeTone, string> = {
  allow: "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]",
  warn: "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]",
  deny: "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]",
  cobalt: "bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]",
  neutral: "bg-[#F1F1EE] border-[#D4D4CE] text-[#52525B]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  allow: "bg-[#059669]",
  warn: "bg-[#D97706]",
  deny: "bg-[#DC2626]",
  cobalt: "bg-[#1E3A8A]",
  neutral: "bg-[#71717A]",
};

export function inferStatusTone(value: string): BadgeTone {
  const upper = value.toUpperCase();
  if (
    [
      "ALLOW",
      "ALLOWED",
      "APPROVED",
      "ACTIVE",
      "COMPLETED",
      "RESOLVED",
      "TRUE",
    ].includes(upper)
  ) {
    return "allow";
  }
  if (
    [
      "PENDING",
      "REQUIRE_APPROVAL",
      "PROCESSING",
      "IN_PROGRESS",
      "OPEN",
      "HR",
    ].includes(upper)
  ) {
    return "warn";
  }
  if (
    [
      "DENY",
      "DENIED",
      "REJECTED",
      "FLAGGED",
      "FAILED",
      "INACTIVE",
      "TERMINATED",
      "FALSE",
    ].includes(upper)
  ) {
    return "deny";
  }
  if (["ADMIN", "ANNUAL"].includes(upper)) {
    return "cobalt";
  }
  return "neutral";
}

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const resolved = tone ?? inferStatusTone(label);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase font-mono-tabular ${TONE_CLASSES[resolved]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[resolved]}`} aria-hidden="true" />
      {label.replaceAll("_", " ")}
    </span>
  );
}

export function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white border border-[#E4E4DF] rounded-lg ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 pb-6 mb-6 border-b border-[#E4E4DF] sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1E3A8A] font-mono-tabular mb-1">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#52525B] max-w-2xl">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function AlertBanner({
  variant,
  message,
  onDismiss,
}: {
  variant: "error" | "success" | "info";
  message: string;
  onDismiss?: () => void;
}) {
  const styles = {
    error: "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]",
    success: "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]",
    info: "bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]",
  }[variant];

  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "success"
      ? CheckCircle2
      : Info;

  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-0.5 rounded hover:bg-black/5"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#D4D4CE] rounded-lg bg-[#FAFAF8]">
      <div className="h-10 w-10 rounded-md border border-[#E4E4DF] bg-white flex items-center justify-center text-[#52525B] mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#111113]">{title}</h3>
      <p className="mt-1 text-sm text-[#52525B] max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#E4E4DF] bg-white shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E4DF] px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-[#111113]">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs text-[#52525B]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-transparent text-[#52525B] hover:bg-[#F1F1EE] hover:text-[#111113]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
