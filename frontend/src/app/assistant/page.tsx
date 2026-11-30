"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Bot,
  MessageSquarePlus,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AlertBanner, PageHeader, Panel, StatusBadge } from "@/components/ui";
import { ApiError, chatApi } from "@/lib/api";
import type {
  ChatMessageItem,
  ChatSessionOut,
  CitationOut,
  ToolCallAuditOut,
} from "@/types/api";

const SUGGESTED_PROMPTS = [
  "What is our code of conduct on conflicts of interest?",
  "Check my leave balance",
  "Show my leave request history",
  "Show employee record EMP-003",
  "Approve leave request 507f1f77bcf86cd799439011",
];

function AssistantWorkspace() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";

  const [sessions, setSessions] = useState<ChatSessionOut[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState(initialQuery);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const list = await chatApi.sessions();
      setSessions(list);
    } catch {
      // Ignore initial load failure
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function selectSession(id: string) {
    setError(null);
    try {
      const full = await chatApi.getSession(id);
      setActiveSessionId(full.id);
      setMessages(full.messages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load session");
    }
  }

  function startNewSession() {
    setActiveSessionId(null);
    setMessages([]);
    setError(null);
  }

  async function sendMessage(textToSend?: string) {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    if (!textToSend) setInput("");

    const optimisticUser: ChatMessageItem = {
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await chatApi.send(trimmed, activeSessionId);
      setActiveSessionId(res.session_id);
      const assistantMsg: ChatMessageItem = {
        role: "assistant",
        content: res.reply,
        citations: res.citations,
        tool_calls: res.tool_calls,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      await loadSessions();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Assistant request failed");
    } finally {
      setSending(false);
    }
  }

  const allToolEvents: ToolCallAuditOut[] = messages.flatMap(
    (m) => m.tool_calls ?? []
  );
  const allCitations: CitationOut[] = messages.flatMap((m) => m.citations ?? []);

  return (
    <>
      <PageHeader
        eyebrow="LangGraph + Cloak Gateway"
        title="AI HR Assistant"
        description="Natural-language HR policy retrieval and operations. Every tool call is validated in real time by Cloak against your role and ownership scope."
        actions={
          <button
            type="button"
            onClick={startNewSession}
            className="inline-flex items-center gap-2 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#111113] hover:bg-[#F1F1EE]"
          >
            <MessageSquarePlus className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>New Session</span>
          </button>
        }
      />

      {error && (
        <div className="mb-4">
          <AlertBanner
            variant="error"
            message={error}
            onDismiss={() => setError(null)}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Session Rail */}
        <Panel className="lg:col-span-3 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4E4DF] bg-[#FAFAF8] flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#52525B] font-mono-tabular">
              Sessions
            </span>
            <span className="text-[11px] font-mono-tabular text-[#71717A]">
              {sessions.length}
            </span>
          </div>
          <div className="max-h-72 lg:max-h-[540px] overflow-y-auto divide-y divide-[#E4E4DF]">
            {loadingSessions ? (
              <p className="p-4 text-xs text-[#71717A]">Loading history...</p>
            ) : sessions.length === 0 ? (
              <p className="p-4 text-xs text-[#71717A]">
                No saved conversations yet. Send a message to begin.
              </p>
            ) : (
              sessions.map((s) => {
                const active = s.id === activeSessionId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void selectSession(s.id)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      active ? "bg-[#EFF6FF]" : "hover:bg-[#FAFAF8]"
                    }`}
                  >
                    <p
                      className={`text-xs font-medium truncate ${
                        active ? "text-[#1E3A8A]" : "text-[#111113]"
                      }`}
                    >
                      {s.title || "HR Conversation"}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono-tabular text-[#71717A]">
                      {s.messages.length} msgs
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </Panel>

        {/* Chat Stream */}
        <Panel className="lg:col-span-6 flex flex-col h-[640px] overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E4E4DF] bg-[#FAFAF8] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111113]">
              <Bot className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
              <span>Conversation Stream</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#71717A]">
              {activeSessionId ? `session:${activeSessionId.slice(-6)}` : "new-session"}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 && (
              <div className="py-6">
                <p className="text-sm font-semibold text-[#111113]">
                  Start a secure HR inquiry
                </p>
                <p className="mt-1 text-xs text-[#52525B]">
                  Try asking policy questions, checking your leave balance, or
                  testing Cloak access-control boundaries:
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="text-left rounded-md border border-[#E4E4DF] bg-[#FAFAF8] px-3 py-2 text-xs text-[#111113] hover:border-[#1E3A8A] hover:bg-[#EFF6FF] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={idx}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[90%] rounded-lg px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                      isUser
                        ? "bg-[#1E3A8A] text-white"
                        : "bg-[#FAFAF8] border border-[#E4E4DF] text-[#111113]"
                    }`}
                  >
                    {msg.content}
                  </div>

                  {!isUser && msg.tool_calls && msg.tool_calls.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.tool_calls.map((tc, tIdx) => (
                        <span
                          key={tIdx}
                          className="inline-flex items-center gap-1.5 rounded border border-[#E4E4DF] bg-white px-2 py-0.5 text-[11px] font-mono-tabular text-[#52525B]"
                        >
                          <span>{tc.tool_name}</span>
                          <StatusBadge label={tc.decision} />
                        </span>
                      ))}
                    </div>
                  )}

                  {!isUser && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2 w-full max-w-[90%] space-y-1.5">
                      <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#71717A] flex items-center gap-1">
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        <span>Verified Sources</span>
                      </p>
                      {msg.citations.slice(0, 3).map((cit, cIdx) => (
                        <div
                          key={cIdx}
                          className="rounded-md border border-[#E4E4DF] bg-white p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#111113]">
                              {cit.document_name} · Page {cit.page_number}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[#71717A]">
                              score {cit.score.toFixed(2)}
                            </span>
                          </div>
                          <p className="mt-1 text-[#52525B] line-clamp-2">
                            {cit.snippet}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#52525B]">
                <Shield className="h-3.5 w-3.5 text-[#1E3A8A] animate-pulse" aria-hidden="true" />
                <span>Agent reasoning & Cloak validation in progress...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3.5 border-t border-[#E4E4DF] bg-white flex items-end gap-2.5"
          >
            <div className="flex-1">
              <label htmlFor="chat-prompt-input" className="sr-only">
                Message HireGuard AI
              </label>
              <textarea
                id="chat-prompt-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder="Ask an HR policy question or request an operation..."
                className="w-full resize-none rounded-md border border-[#D4D4CE] bg-[#FAFAF8] px-3 py-2 text-sm text-[#111113] placeholder:text-[#71717A] focus:bg-white focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="h-11 px-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1E3A8A] text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-50 transition-colors"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </Panel>

        {/* Cloak Security Inspector */}
        <Panel className="lg:col-span-3 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4E4DF] bg-[#111113] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold font-mono-tabular">
              <Terminal className="h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" />
              <span>Cloak Inspector</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#34D399]">
              ENFORCED
            </span>
          </div>

          <div className="p-4 space-y-4 max-h-[580px] overflow-y-auto">
            <div>
              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#71717A] mb-2">
                Tool Evaluations ({allToolEvents.length})
              </p>
              {allToolEvents.length === 0 ? (
                <p className="text-xs text-[#71717A] rounded-md border border-dashed border-[#D4D4CE] p-3">
                  Tool calls intercepted by Cloak will appear here with ALLOW,
                  DENY, or REQUIRE_APPROVAL decisions.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {allToolEvents.map((ev, i) => (
                    <div
                      key={i}
                      className="rounded-md border border-[#E4E4DF] bg-[#FAFAF8] p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-semibold text-[#111113] truncate">
                          {ev.tool_name}
                        </span>
                        <StatusBadge label={ev.decision} />
                      </div>
                      {ev.resource_id && (
                        <p className="font-mono-tabular text-[11px] text-[#52525B] truncate">
                          resource: {ev.resource_id}
                        </p>
                      )}
                      <p className="text-[#52525B] leading-snug">{ev.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#E4E4DF]">
              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#71717A] mb-2">
                Prompt-Injection Guard
              </p>
              <div className="rounded-md border border-[#E4E4DF] bg-white p-3 text-xs text-[#52525B] flex items-start gap-2">
                {allCitations.length > 0 ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Retrieved chunks wrapped as untrusted data; only role-permitted
                      Qdrant vectors loaded ({allCitations.length} citation chunk(s)).
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-4 w-4 text-[#1E3A8A] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Identity context bound server-side from JWT. LLM arguments
                      cannot override user_id or role.
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}

export default function AssistantPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="p-8 text-sm text-[#52525B]">
            Loading AI Assistant...
          </div>
        }
      >
        <AssistantWorkspace />
      </Suspense>
    </AppShell>
  );
}
