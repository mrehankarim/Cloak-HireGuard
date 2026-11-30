"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertBanner,
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/ui";
import { ApiError, supportApi } from "@/lib/api";
import type { SupportRequestOut } from "@/types/api";

export default function SupportPage() {
  const [tickets, setTickets] = useState<SupportRequestOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState("Payroll");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const list = await supportApi.myList();
      setTickets(list);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load your support requests."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await supportApi.create(category, description);
      setSuccess("Support request submitted to HR.");
      setDescription("");
      setModalOpen(false);
      await loadTickets();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit ticket");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="HR Helpdesk"
        title="Support Desk"
        description="Submit inquiries to Human Resources and review HR responses."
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
            <span>New Support Request</span>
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

      {tickets.length === 0 && !loading ? (
        <EmptyState
          icon={<LifeBuoy className="h-5 w-5" aria-hidden="true" />}
          title="No support requests submitted"
          description="Need help with benefits, documents, or workplace requests? Open a support ticket."
        />
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <Panel key={t.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-semibold text-[#111113]">
                    {t.category}
                  </span>
                  <span className="text-xs font-mono-tabular text-[#71717A]">
                    #{t.id.slice(-6)}
                  </span>
                </div>
                <StatusBadge label={t.status} />
              </div>
              <p className="mt-2 text-sm text-[#52525B]">{t.description}</p>
              {t.hr_response && (
                <div className="mt-3 rounded-md border border-[#E4E4DF] bg-[#FAFAF8] p-3 text-xs">
                  <span className="font-mono-tabular uppercase tracking-wider text-[#1E3A8A] font-semibold">
                    HR Response:
                  </span>{" "}
                  <span className="text-[#111113]">{t.hr_response}</span>
                </div>
              )}
              <p className="mt-3 text-[11px] font-mono-tabular text-[#71717A]">
                Submitted {new Date(t.created_at).toLocaleString()}
              </p>
            </Panel>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title="New HR Support Request"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label
              htmlFor="support-cat"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Category
            </label>
            <select
              id="support-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
            >
              <option value="Payroll">Payroll</option>
              <option value="Benefits">Benefits</option>
              <option value="Policy Clarification">Policy Clarification</option>
              <option value="Workplace & IT">Workplace & IT</option>
              <option value="General">General</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="support-desc"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Description
            </label>
            <textarea
              id="support-desc"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe how HR can help..."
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
              {submitting ? "Submitting..." : "Submit Ticket"}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
