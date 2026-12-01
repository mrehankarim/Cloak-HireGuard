import type {
  AuditChainVerifyOut,
  AuditDecision,
  AuditLogOut,
  ChatResponse,
  ChatSessionOut,
  DlpCanaryOut,
  DlpOverviewOut,
  DocumentOut,
  EmployeeCreateInput,
  EmployeeOut,
  EmployeeUpdateInput,
  EmploymentStatus,
  LeaveBalanceOut,
  LeaveRequestOut,
  LeaveStatus,
  LeaveType,
  SecurityPolicyOut,
  SupportRequestOut,
  SupportStatus,
  ThreatRadarOverviewOut,
  ThreatUserStatusOut,
  TokenResponse,
  UserAdminOut,
  UserOut,
  UserRole,
} from "@/types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "/api/v1";

const TOKEN_STORAGE_KEY = "hireguard_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail
        .map((item: { msg?: string; loc?: unknown[] }) => item.msg || JSON.stringify(item))
        .join("; ");
    }
    return res.statusText || "Request failed";
  } catch {
    return res.statusText || "Request failed";
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  withAuth = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (withAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const msg = await parseErrorMessage(res);
    throw new ApiError(res.status, msg);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const authApi = {
  login: (email: string, password: string) =>
    apiFetch<TokenResponse>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false
    ),
  register: (name: string, email: string, password: string) =>
    apiFetch<UserOut>(
      "/auth/register",
      { method: "POST", body: JSON.stringify({ name, email, password, role: "EMPLOYEE" }) },
      false
    ),
  logout: () => apiFetch<void>("/auth/logout", { method: "POST" }),
  me: () => apiFetch<UserOut>("/auth/me"),
  changePassword: (current_password: string, new_password: string) =>
    apiFetch<void>("/auth/me/password", {
      method: "PATCH",
      body: JSON.stringify({ current_password, new_password }),
    }),
};

export const employeesApi = {
  me: () => apiFetch<EmployeeOut>("/employees/me"),
  list: (params?: { department?: string; employment_status?: EmploymentStatus }) => {
    const qs = new URLSearchParams();
    if (params?.department) qs.set("department", params.department);
    if (params?.employment_status) qs.set("employment_status", params.employment_status);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<EmployeeOut[]>(`/employees${suffix}`);
  },
  get: (employeeId: string) => apiFetch<EmployeeOut>(`/employees/${encodeURIComponent(employeeId)}`),
  create: (payload: EmployeeCreateInput) =>
    apiFetch<EmployeeOut>("/employees", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (employeeId: string, payload: EmployeeUpdateInput) =>
    apiFetch<EmployeeOut>(`/employees/${encodeURIComponent(employeeId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deactivate: (employeeId: string) =>
    apiFetch<EmployeeOut>(`/employees/${encodeURIComponent(employeeId)}/deactivate`, {
      method: "PATCH",
    }),
};

export const leaveApi = {
  balance: () => apiFetch<LeaveBalanceOut>("/leave/balance"),
  submit: (payload: {
    leave_type: LeaveType;
    start_date: string;
    end_date: string;
    reason: string;
  }) =>
    apiFetch<LeaveRequestOut>("/leave/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  myRequests: () => apiFetch<LeaveRequestOut[]>("/leave/requests"),
  getRequest: (id: string) => apiFetch<LeaveRequestOut>(`/leave/requests/${id}`),
  hrList: (status?: LeaveStatus) => {
    const suffix = status ? `?status=${status}` : "";
    return apiFetch<LeaveRequestOut[]>(`/hr/leave-requests${suffix}`);
  },
  hrApprove: (id: string, comment?: string) =>
    apiFetch<LeaveRequestOut>(`/hr/leave-requests/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(comment ? { comment } : {}),
    }),
  hrReject: (id: string, comment?: string) =>
    apiFetch<LeaveRequestOut>(`/hr/leave-requests/${id}/reject`, {
      method: "POST",
      body: JSON.stringify(comment ? { comment } : {}),
    }),
};

export const documentsApi = {
  list: () => apiFetch<DocumentOut[]>("/documents"),
  upload: (formData: FormData, asyncProcessing = false) =>
    apiFetch<DocumentOut>(`/documents/upload?async_processing=${asyncProcessing}`, {
      method: "POST",
      body: formData,
    }),
  deactivate: (id: string) =>
    apiFetch<DocumentOut>(`/documents/${id}/deactivate`, { method: "PATCH" }),
  activate: (id: string) =>
    apiFetch<DocumentOut>(`/documents/${id}/activate`, { method: "PATCH" }),
  remove: (id: string) =>
    apiFetch<void>(`/documents/${id}`, { method: "DELETE" }),
};

export const chatApi = {
  send: (message: string, sessionId?: string | null) =>
    apiFetch<ChatResponse>("/chat", {
      method: "POST",
      body: JSON.stringify({
        message,
        ...(sessionId ? { session_id: sessionId } : {}),
      }),
    }),
  sessions: () => apiFetch<ChatSessionOut[]>("/chat/sessions"),
  getSession: (id: string) => apiFetch<ChatSessionOut>(`/chat/sessions/${id}`),
};

export const supportApi = {
  create: (category: string, description: string) =>
    apiFetch<SupportRequestOut>("/support-requests", {
      method: "POST",
      body: JSON.stringify({ category, description }),
    }),
  myList: () => apiFetch<SupportRequestOut[]>("/support-requests"),
  hrList: (status?: SupportStatus) => {
    const suffix = status ? `?status=${status}` : "";
    return apiFetch<SupportRequestOut[]>(`/hr/support-requests${suffix}`);
  },
  hrRespond: (
    id: string,
    payload: { status?: SupportStatus; hr_response?: string }
  ) =>
    apiFetch<SupportRequestOut>(`/hr/support-requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};

export const adminApi = {
  listUsers: () => apiFetch<UserAdminOut[]>("/admin/users"),
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
    designation?: string;
    joining_date?: string;
    annual_leave_balance?: number;
    sick_leave_balance?: number;
  }) =>
    apiFetch<UserAdminOut>("/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateUserRole: (userId: string, role: UserRole) =>
    apiFetch<UserAdminOut>(`/admin/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  updateUserStatus: (userId: string, is_active: boolean) =>
    apiFetch<UserAdminOut>(`/admin/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }),
  listPolicies: (role?: UserRole) => {
    const suffix = role ? `?role=${role}` : "";
    return apiFetch<SecurityPolicyOut[]>(`/admin/security-policies${suffix}`);
  },
  upsertPolicy: (payload: {
    role: UserRole;
    tool_name: string;
    allowed: boolean;
    requires_approval: boolean;
  }) =>
    apiFetch<SecurityPolicyOut>("/admin/security-policies", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  auditLogs: (params?: {
    skip?: number;
    limit?: number;
    tool_name?: string;
    user_id?: string;
    decision?: AuditDecision;
  }) => {
    const qs = new URLSearchParams();
    if (params?.skip !== undefined) qs.set("skip", String(params.skip));
    if (params?.limit !== undefined) qs.set("limit", String(params.limit));
    if (params?.tool_name) qs.set("tool_name", params.tool_name);
    if (params?.user_id) qs.set("user_id", params.user_id);
    if (params?.decision) qs.set("decision", params.decision);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<AuditLogOut[]>(`/admin/audit-logs${suffix}`);
  },
  verifyAuditChain: () =>
    apiFetch<AuditChainVerifyOut>("/admin/audit-logs/verify"),
  dlpOverview: () => apiFetch<DlpOverviewOut>("/admin/dlp/overview"),
  createDlpCanary: (payload: {
    label: string;
    token_value: string;
    allowed_roles: UserRole[];
  }) =>
    apiFetch<DlpCanaryOut>("/admin/dlp/canaries", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleDlpCanary: (canaryId: string) =>
    apiFetch<DlpCanaryOut>(`/admin/dlp/canaries/${canaryId}/toggle`, {
      method: "PATCH",
    }),
  deleteDlpCanary: (canaryId: string) =>
    apiFetch<void>(`/admin/dlp/canaries/${canaryId}`, {
      method: "DELETE",
    }),
  threatRadarOverview: () =>
    apiFetch<ThreatRadarOverviewOut>("/admin/threat-radar"),
  resetUserThreat: (userId: string) =>
    apiFetch<ThreatUserStatusOut>(`/admin/threat-radar/users/${userId}/reset`, {
      method: "POST",
    }),
  lockUserAssistant: (userId: string, locked: boolean, reason?: string) =>
    apiFetch<ThreatUserStatusOut>(`/admin/threat-radar/users/${userId}/lock`, {
      method: "PATCH",
      body: JSON.stringify({ locked, ...(reason ? { reason } : {}) }),
    }),
};
