"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileText, Power, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertBanner,
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError, documentsApi } from "@/lib/api";
import type { DocumentOut, UserRole } from "@/types/api";

const ALL_ROLES: UserRole[] = ["EMPLOYEE", "HR", "ADMIN"];

export default function PoliciesPage() {
  const { user } = useAuth();
  const isHrOrAdmin = user?.role === "HR" || user?.role === "ADMIN";

  const [docs, setDocs] = useState<DocumentOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("HR Policy");
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>([
    "EMPLOYEE",
    "HR",
    "ADMIN",
  ]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await documentsApi.list();
      setDocs(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  function toggleRole(role: UserRole) {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please select a PDF file.");
      return;
    }
    if (selectedRoles.length === 0) {
      setError("Select at least one allowed role.");
      return;
    }
    setError(null);
    setSuccess(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title.trim() || file.name);
      fd.append("category", category.trim() || "General");
      fd.append("allowed_roles", selectedRoles.join(","));
      await documentsApi.upload(fd, false);
      setSuccess("PDF uploaded, chunked, and indexed into Qdrant.");
      setFile(null);
      setTitle("");
      setModalOpen(false);
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleToggleActive(doc: DocumentOut) {
    setError(null);
    setSuccess(null);
    try {
      if (doc.is_active) {
        await documentsApi.deactivate(doc.id);
        setSuccess(`Deactivated "${doc.title}" — excluded from employee RAG.`);
      } else {
        await documentsApi.activate(doc.id);
        setSuccess(`Activated "${doc.title}".`);
      }
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    }
  }

  async function handleDelete(doc: DocumentOut) {
    setError(null);
    setSuccess(null);
    try {
      await documentsApi.remove(doc.id);
      setSuccess(`Deleted "${doc.title}" and purged Qdrant embeddings.`);
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  const filtered = docs.filter(
    (d) =>
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.category.toLowerCase().includes(search.toLowerCase()) ||
      d.filename.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShell>
      <PageHeader
        eyebrow="Qdrant Knowledge Base"
        title="HR Policy Library"
        description={
          isHrOrAdmin
            ? "Upload PDF policies, configure role visibility, and control active RAG vector availability."
            : "Policies authorized for your role. Deactivated or restricted documents are hidden automatically."
        }
        actions={
          isHrOrAdmin && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Policy PDF</span>
            </button>
          )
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

      <div className="mb-4">
        <label htmlFor="doc-search" className="sr-only">
          Search policies
        </label>
        <input
          id="doc-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by title, filename, or category..."
          className="w-full sm:w-80 h-10 rounded-md border border-[#D4D4CE] bg-white px-3.5 text-sm text-[#111113]"
        />
      </div>

      {filtered.length === 0 && !loading ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" aria-hidden="true" />}
          title="No matching policy documents"
          description={
            isHrOrAdmin
              ? "Upload a PDF policy document to index it into Qdrant for permission-aware RAG."
              : "No active policy documents are currently authorized for your role."
          }
        />
      ) : (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFAF8] border-b border-[#E4E4DF] text-[11px] font-mono-tabular uppercase text-[#71717A]">
                <tr>
                  <th className="px-5 py-3 font-medium">Document</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Allowed Roles</th>
                  <th className="px-5 py-3 font-medium">Chunks</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  {isHrOrAdmin && (
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4DF]">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#111113]">{doc.title}</p>
                      <p className="text-xs font-mono-tabular text-[#71717A]">
                        {doc.filename}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#52525B]">
                      {doc.category}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {doc.allowed_roles.map((r) => (
                          <StatusBadge key={r} label={r} />
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#52525B]">
                      {doc.chunk_count}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={doc.is_active ? doc.processing_status : "INACTIVE"}
                      />
                    </td>
                    {isHrOrAdmin && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(doc)}
                            className="inline-flex items-center gap-1 rounded border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#111113] hover:bg-[#F1F1EE]"
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{doc.is_active ? "Deactivate" : "Activate"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(doc)}
                            aria-label={`Delete ${doc.title}`}
                            className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Modal
        open={modalOpen}
        title="Upload HR Policy PDF"
        description="Text will be extracted, chunked, embedded, and indexed into Qdrant with role filters."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label
              htmlFor="policy-title"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Document Title
            </label>
            <input
              id="policy-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Employee Code of Conduct 2026"
              className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
            />
          </div>

          <div>
            <label
              htmlFor="policy-category"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              Category
            </label>
            <input
              id="policy-category"
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Ethics & Compliance"
              className="w-full h-11 rounded-md border border-[#D4D4CE] bg-white px-3 text-sm text-[#111113]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
              Allowed Roles (Vector Permission Filter)
            </span>
            <div className="flex flex-wrap gap-3 pt-1">
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#111113]"
                >
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="h-4 w-4 accent-[#1E3A8A]"
                  />
                  <span className="font-mono-tabular">{role}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="policy-file"
              className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5"
            >
              PDF File
            </label>
            <input
              id="policy-file"
              type="file"
              accept=".pdf,application/pdf"
              required
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-[#52525B] file:mr-3 file:rounded-md file:border file:border-[#D4D4CE] file:bg-[#FAFAF8] file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#111113]"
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
              disabled={uploading}
              className="h-10 px-4 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50"
            >
              {uploading ? "Indexing PDF..." : "Upload & Index"}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
