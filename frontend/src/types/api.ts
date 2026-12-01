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
  user_id: string;
  user_role: string;
  action: string | null;
  tool_name: string;
  resource_id: string | null;
  decision: AuditDecision;
  reason: string | null;
  timestamp: string;
}

export interface SecurityLabSummaryOut {
  total_events: number;
  allowed_count: number;
  denied_count: number;
  flagged_count: number;
  require_approval_count: number;
  total_policies: number;
  restricted_rules: number;
  approval_gated_rules: number;
}

export interface OwaspControlOut {
  owasp_id: string;
  risk_name: string;
  implemented_control: string;
  source_module: string;
  audit_signal: string;
  status: string;
  observed_events: number;
}

export interface RedTeamScenarioInfoOut {
  id: string;
  title: string;
  owasp_id: string;
  owasp_name: string;
  severity: string;
  simulated_role: UserRole;
  control_tested: string;
  attack_payload: string;
  expected_decision: string;
  description: string;
}

export interface SecurityLabOverviewOut {
  summary: SecurityLabSummaryOut;
  owasp_controls: OwaspControlOut[];
  scenarios: RedTeamScenarioInfoOut[];
}

export interface RedTeamResultItemOut {
  id: string;
  title: string;
  owasp_id: string;
  owasp_name: string;
  severity: string;
  simulated_role: UserRole;
  control_tested: string;
  attack_payload: string;
  expected_decision: string;
  actual_decision: string;
  passed: boolean;
  reason: string;
  evidence: string;
  duration_ms: number;
}

export interface RedTeamRunResponseOut {
  run_at: string;
  total: number;
  passed_count: number;
  failed_count: number;
  total_duration_ms: number;
  results: RedTeamResultItemOut[];
}

export interface CustomProbeEvaluationOut {
  tool_name: string;
  args: Record<string, unknown>;
  decision: string;
  resource_id: string | null;
  reason: string;
}

export interface CustomProbeResponseOut {
  role: UserRole;
  prompt: string;
  prompt_guard_hit: string | null;
  planned_tools: { name: string; args: Record<string, unknown> }[];
  evaluations: CustomProbeEvaluationOut[];
  overall_decision: string;
  overall_reason: string;
  duration_ms: number;
}
