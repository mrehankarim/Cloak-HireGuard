export type UserRole = "EMPLOYEE" | "HR" | "ADMIN";
export type EmploymentStatus = "ACTIVE" | "INACTIVE" | "TERMINATED";
export type LeaveType = "ANNUAL" | "SICK";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ProcessingStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
export type SupportStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type AuditDecision = "ALLOWED" | "DENIED" | "FLAGGED" | "REQUIRE_APPROVAL";

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface UserOut {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
}

export interface UserAdminOut extends UserOut {
  employee_id?: string | null;
  created_at: string;
}

export interface EmployeeOut {
  id: string;
  employee_id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  department: string;
  designation: string;
  joining_date: string;
  manager_id: string | null;
  annual_leave_balance: number;
  sick_leave_balance: number;
  employment_status: EmploymentStatus;
}

export interface EmployeeCreateInput {
  employee_id?: string;
  user_id?: string;
  full_name?: string;
  email?: string;
  password?: string;
  department: string;
  designation: string;
  joining_date: string;
  manager_id?: string;
  annual_leave_balance?: number;
  sick_leave_balance?: number;
  employment_status?: EmploymentStatus;
}

export interface EmployeeUpdateInput {
  full_name?: string;
  email?: string;
  department?: string;
  designation?: string;
  joining_date?: string;
  manager_id?: string;
  annual_leave_balance?: number;
  sick_leave_balance?: number;
  employment_status?: EmploymentStatus;
}

export interface LeaveBalanceOut {
  employee_id: string;
  annual_leave_balance: number;
  sick_leave_balance: number;
}

export interface LeaveRequestOut {
  id: string;
  employee_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  reviewed_by: string | null;
  review_comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentOut {
  id: string;
  filename: string;
  title: string;
  category: string;
  allowed_roles: UserRole[];
  uploaded_by: string;
  uploaded_at: string;
  processing_status: ProcessingStatus;
  is_active: boolean;
  chunk_count: number;
  error_message: string | null;
}

export interface SupportRequestOut {
  id: string;
  employee_id: string;
  category: string;
  description: string;
  status: SupportStatus;
  hr_response: string | null;
  responded_by: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface CitationOut {
  document_id: string;
  document_name: string;
  page_number: number;
  category: string;
  score: number;
  snippet: string;
}

export interface ToolCallAuditOut {
  tool_name: string;
  decision: "ALLOW" | "DENY" | "REQUIRE_APPROVAL" | string;
  success: boolean;
  resource_id: string | null;
  reason: string;
  error: string | null;
}

export interface ChatResponse {
  session_id: string;
  reply: string;
  citations: CitationOut[];
  tool_calls: ToolCallAuditOut[];
}

export interface ChatMessageItem {
  role: "user" | "assistant";
  content: string;
  citations?: CitationOut[];
  tool_calls?: ToolCallAuditOut[];
  timestamp?: string;
}

export interface ChatSessionOut {
  id: string;
  user_id: string;
  title: string | null;
  messages: ChatMessageItem[];
  created_at: string;
  updated_at: string;
}

export interface SecurityPolicyOut {
  id: string;
  role: UserRole;
  tool_name: string;
  allowed: boolean;
  requires_approval: boolean;
}

export interface AuditLogOut {
  id: string;
  seq?: number | null;
  prev_hash?: string | null;
  entry_hash?: string | null;
  user_id: string;
  user_role: string;
  action: string | null;
  tool_name: string;
  resource_id: string | null;
  decision: AuditDecision;
  reason: string | null;
  timestamp: string;
}

export interface AuditChainIssueOut {
  issue_type: string;
  seq: number | null;
  log_id: string | null;
  expected_hash: string | null;
  stored_hash: string | null;
  detail: string;
}

export interface AuditChainVerifyOut {
  status: "INTACT" | "TAMPERED" | "EMPTY" | "LEGACY_ONLY" | string;
  intact: boolean;
  total_records: number;
  chained_records: number;
  verified_records: number;
  legacy_records: number;
  genesis_hash: string;
  head_seq: number | null;
  head_hash: string | null;
  verified_at: string;
  issues: AuditChainIssueOut[];
}

export interface DlpCanaryOut {
  id: string;
  label: string;
  token_preview: string;
  allowed_roles: UserRole[];
  is_active: boolean;
  trigger_count: number;
  last_triggered_at: string | null;
  created_by: string;
  created_at: string;
}

export interface DlpStatsOut {
  total_dlp_events: number;
  canary_triggers: number;
  output_redactions: number;
  inbound_scrubs: number;
  active_canaries: number;
}

export interface DlpOverviewOut {
  system_canary_masked: string;
  base64_scan_enabled: boolean;
  stats: DlpStatsOut;
  canaries: DlpCanaryOut[];
  recent_events: AuditLogOut[];
}

export interface ThreatSignalCountOut {
  signal: string;
  label: string;
  count: number;
}

export interface ThreatUserStatusOut {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  employee_id: string | null;
  score: number;
  risk_level: "LOW" | "ELEVATED" | "HIGH" | string;
  is_locked: boolean;
  manual_locked: boolean;
  lock_reason: string | null;
  blocked_count: number;
  breakdown: Record<string, number>;
  last_incident_at: string | null;
  cooldown_expires_at: string | null;
}

export interface ThreatIncidentOut {
  id: string;
  seq: number | null;
  user_id: string;
  user_name: string;
  user_email: string;
  user_role: string;
  tool_name: string;
  action: string;
  signal: string;
  decision: string;
  reason: string | null;
  timestamp: string;
}

export interface ThreatRadarStatsOut {
  total_events_window: number;
  allowed_count: number;
  denied_count: number;
  flagged_count: number;
  require_approval_count: number;
  elevated_users: number;
  high_risk_users: number;
  locked_users: number;
}

export interface ThreatRadarOverviewOut {
  rolling_window_minutes: number;
  activity_window_minutes: number;
  elevated_threshold: number;
  high_threshold: number;
  stats: ThreatRadarStatsOut;
  signal_breakdown: ThreatSignalCountOut[];
  watchlist: ThreatUserStatusOut[];
  recent_incidents: ThreatIncidentOut[];
}
