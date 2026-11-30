# SOFTWARE REQUIREMENTS SPECIFICATION

## HireGuard AI
### A Security-Enforced Agentic HR Management System

**Organization:** NexaWorks Technologies (Pvt.) Ltd. (Fictional Organization)

**Project Domain:** Information Security and Agentic AI

**Backend:** FastAPI

**Frontend:** Next.js / React

**Primary Database:** MongoDB

**Vector Database:** Qdrant

**Agent Framework:** LangGraph

---

# 1. Introduction

## 1.1 Purpose

HireGuard AI is a web-based Human Resource Management System designed for NexaWorks Technologies (Pvt.) Ltd. It provides basic employee management, leave management, and HR document management functionality integrated with an AI-powered HR assistant.

The application enables employees to access HR policies, retrieve personal employment information, and perform basic HR operations through a web interface and an AI agent.

The system uses Retrieval-Augmented Generation (RAG) to answer employee questions using organizational HR policies and documentation.

To address security risks associated with AI agents, HireGuard incorporates Cloak, an independent policy enforcement gateway that intercepts and validates agent tool calls before execution.

Cloak ensures that AI agents cannot perform unauthorized operations, retrieve restricted employee information, or bypass organizational access-control policies.

## 1.2 Scope

The system will provide three primary user roles:

- Employee
- HR
- Administrator

Its scope includes:

- Employee profile management.
- Leave balance management.
- Leave request submission and approval.
- HR policy document management.
- AI-powered HR assistance.
- Permission-aware document retrieval.
- Agent-based HR operations.
- Centralized tool authorization.
- Security audit logging.
- Basic user and role management.

The application will use publicly available HR documentation as reference material and synthetic employee records for demonstration.

## 1.3 Objectives

The primary objectives are:

1. Develop a functional HR management web application.
2. Implement an AI-powered HR assistant using RAG.
3. Develop a LangGraph-based agent capable of performing basic HR operations.
4. Implement an independent security gateway for agent tool execution.
5. Enforce role-based and resource-level access control.
6. Prevent unauthorized access to employee information.
7. Protect against indirect prompt injection attacks.
8. Implement security audit logging.

---

# 2. Overall System Description

## 2.1 Product Perspective

HireGuard AI will operate as a web application consisting of a frontend, backend API, AI agent service, security enforcement layer, and database infrastructure.

The frontend will communicate with the FastAPI backend through authenticated REST APIs.

FastAPI will handle authentication, authorization, employee operations, document processing, RAG execution, and agent interactions.

MongoDB will store application records, while Qdrant will store document embeddings and associated metadata.

The LangGraph agent will interact with application functionality through a predefined collection of tools.

All agent tool executions must pass through Cloak before accessing protected resources or performing operations.

## 2.2 User Classes

### 2.2.1 Employee

Employees shall be able to:

- Log into the application.
- View their personal profile.
- View their department and employment information.
- Check annual and sick leave balances.
- Submit leave requests.
- View their leave request history.
- Ask questions about HR policies.
- Retrieve authorized HR documents.
- Interact with the AI HR assistant.

### 2.2.2 HR

HR personnel shall be able to:

- View employee records.
- Add new employees.
- Update employee information.
- Deactivate employee accounts.
- View employee leave balances.
- View submitted leave requests.
- Approve or reject leave requests.
- Upload HR policy documents.
- Manage uploaded documents.
- View and respond to employee support requests.

### 2.2.3 Administrator

Administrators shall be able to:

- Create employee and HR accounts.
- Assign user roles.
- Activate or deactivate accounts.
- Configure basic security permissions.
- View system audit logs.

Administrators shall be responsible for system-level access management rather than routine HR operations.

---

# 3. Functional Requirements

## FR-01: Authentication and Role Management

The system shall provide authenticated access.

Each user shall have an assigned role: EMPLOYEE, HR, or ADMIN.

The system shall validate user credentials before granting access.

The system shall enforce role-based permissions on protected operations.

Deactivated users shall not be permitted to access the application.

## FR-02: Employee Management

The system shall maintain employee records.

Each employee record shall contain:

- Employee ID.
- Full name.
- Email address.
- Department.
- Designation.
- Employment joining date.
- Assigned manager, if applicable.
- Employment status.
- Annual leave balance.
- Sick leave balance.

HR shall be able to create, update, view, and deactivate employee records.

Employees shall only be able to access their own protected employment information.

## FR-03: Leave Management

The system shall support basic leave management.

Employees shall be able to:

- View their leave balances.
- Submit leave requests.
- Specify leave type.
- Specify leave start and end dates.
- Provide a leave reason.
- View request statuses.

The system shall support:

- Annual Leave.
- Sick Leave.

HR shall be able to view, approve, or reject submitted leave requests.

The system shall support the following request statuses:

- PENDING
- APPROVED
- REJECTED

Approved requests shall update the corresponding leave balance.

The system shall prevent employees from approving their own leave requests.

## FR-04: HR Document Management

The system shall allow HR personnel to upload PDF-based HR policies.

The system shall extract text from uploaded documents.

Extracted content shall be divided into manageable chunks.

Each chunk shall retain:

- Document ID.
- Document name.
- Page number.
- Document category.
- Access permissions.

The system shall generate embeddings and store them in Qdrant.

HR personnel shall be able to view, upload, deactivate, and remove documents.

## FR-05: Retrieval-Augmented Generation

The system shall provide an AI-powered HR assistant.

Employees shall be able to ask natural-language questions about organizational policies.

The system shall retrieve relevant document chunks using semantic similarity search.

The retrieval process shall apply appropriate document access filters.

Retrieved content shall be provided to the LLM for response generation.

The generated answers shall include supporting document references and page numbers.

The system shall avoid generating unsupported answers when relevant information cannot be retrieved.

## FR-06: AI Agent

The system shall implement an AI agent using LangGraph.

The agent shall interpret user requests and select appropriate registered tools.

The agent shall support the following operations:

- Search HR policies.
- Retrieve the authenticated employee's profile.
- Retrieve the authenticated employee's leave balance.
- Submit leave requests.
- Retrieve personal leave request history.
- Retrieve permitted employee records for HR.
- Create employee support requests.

The agent shall not directly access MongoDB or Qdrant.

All operations shall be executed through registered application tools.

## FR-07: Cloak Security Gateway

The system shall implement an independent security gateway between the AI agent and its application tools.

Every agent tool call shall pass through Cloak before execution.

The gateway shall validate:

- Authenticated user identity.
- User role.
- Requested operation.
- Target resource.
- Resource ownership.
- Required permissions.

The gateway shall support three possible decisions:

- ALLOW
- DENY
- REQUIRE_APPROVAL

Unauthorized operations shall be rejected regardless of the LLM's generated reasoning.

The gateway shall obtain user identity from the authenticated backend context rather than trusting identity information supplied by the LLM.

## FR-08: Role-Based Access Control

The system shall enforce role-specific permissions.

Employees shall only access their own personal information and requests.

HR personnel shall access employee records and perform authorized HR operations.

Administrators shall manage user accounts, roles, and system permissions.

The system shall prevent unauthorized access to protected resources.

## FR-09: Indirect Prompt Injection Protection

The system shall treat uploaded and retrieved document content as untrusted information.

Instructions embedded in retrieved documents shall not override system instructions or security policies.

Retrieved content shall not independently authorize tool execution.

The security gateway shall independently validate all agent operations.

Unauthorized operations shall be rejected even if the agent is influenced by malicious document instructions.

## FR-10: Approval Mechanism

The system shall support approval requirements for sensitive operations.

Leave requests shall require HR approval.

The agent shall not be able to approve requests on its own.

Only authorized HR personnel shall be able to approve or reject pending leave requests.

Approval decisions shall be recorded in the audit system.

## FR-11: Security Audit Logging

The system shall maintain records of security-relevant operations.

Audit records shall contain:

- User ID.
- User role.
- Action.
- Tool name.
- Target resource.
- Authorization decision.
- Timestamp.
- Reason for denial, where applicable.

The system shall record unauthorized access attempts and rejected tool calls.

Ordinary users shall not be able to modify or delete security audit records.

## FR-12: HR Support Requests

Employees shall be able to submit basic HR support requests.

Each request shall contain:

- Request ID.
- Employee ID.
- Category.
- Description.
- Submission timestamp.
- Status.

Employees shall be able to view their own support requests.

HR personnel shall be able to view and respond to submitted requests.

---

# 4. Non-Functional Requirements

## NFR-01: Security

The system shall enforce authorization on the backend.

Protected resources shall follow the principle of least privilege.

Authentication credentials and API secrets shall not be exposed to the frontend.

All protected operations shall require authenticated access.

## NFR-02: Performance

Document retrieval and ordinary database operations should complete within a reasonable response time.

Document ingestion shall support asynchronous processing where appropriate.

## NFR-03: Reliability

Failed tool executions shall not be treated as successful operations.

The system shall handle unavailable documents and failed retrieval operations gracefully.

## NFR-04: Usability

The application shall provide a clean, responsive interface.

Each user shall only see functionality relevant to their assigned role.

AI-generated responses shall display supporting document references.

## NFR-05: Maintainability

The backend shall separate authentication, authorization, document processing, retrieval, agent execution, and security enforcement into independent modules.

---

# 5. System Architecture

The application shall consist of the following components.

### Frontend Layer

Next.js-based web application providing authentication, role-specific dashboards, employee operations, HR operations, and AI chat.

### Backend Layer

FastAPI providing REST APIs, authentication, authorization, employee management, and request handling.

### RAG Layer

Responsible for document ingestion, text extraction, chunking, embedding generation, vector retrieval, and response generation.

### Agent Layer

LangGraph-based AI agent responsible for interpreting employee requests and invoking registered application tools.

### Security Layer

Cloak gateway responsible for authorization, resource ownership validation, approval requirements, and security audit logging.

### Database Layer

MongoDB shall store application records.

Qdrant shall store document embeddings and associated metadata.

---

# 6. Database Requirements

## 6.1 MongoDB Collections

### users

- _id
- name
- email
- password_hash
- role
- is_active
- created_at

### employees

- _id
- employee_id
- user_id
- department
- designation
- joining_date
- annual_leave_balance
- sick_leave_balance
- employment_status

### leave_requests

- _id
- employee_id
- leave_type
- start_date
- end_date
- reason
- status
- reviewed_by
- created_at
- updated_at

### documents

- _id
- filename
- title
- category
- allowed_roles
- uploaded_by
- uploaded_at
- processing_status

### support_requests

- _id
- employee_id
- category
- description
- status
- created_at

### security_policies

- _id
- role
- tool_name
- allowed
- requires_approval

### audit_logs

- _id
- user_id
- user_role
- tool_name
- resource_id
- decision
- reason
- timestamp

### chat_sessions

- _id
- user_id
- messages
- created_at

## 6.2 Qdrant Collection

The vector database shall store document embeddings and metadata.

Each vector record shall contain:

- Chunk ID.
- Document ID.
- Document name.
- Extracted text.
- Page number.
- Allowed roles.
- Document category.

Permission filters shall be applied during retrieval.

---

# 7. External Interface Requirements

## 7.1 Backend API Endpoints

### Authentication

- POST /auth/login
- POST /auth/logout
- GET /auth/me

### Employees

- GET /employees/me
- GET /employees
- POST /employees
- PUT /employees/{employee_id}
- PATCH /employees/{employee_id}/deactivate

### Leave Management

- GET /leave/balance
- POST /leave/requests
- GET /leave/requests
- GET /leave/requests/{request_id}
- GET /hr/leave-requests
- POST /hr/leave-requests/{request_id}/approve
- POST /hr/leave-requests/{request_id}/reject

### Documents

- POST /documents/upload
- GET /documents
- DELETE /documents/{document_id}

### AI Assistant

- POST /chat
- GET /chat/sessions

### Support Requests

- POST /support-requests
- GET /support-requests
- GET /hr/support-requests

### Administration

- POST /admin/users
- PATCH /admin/users/{user_id}/role
- PATCH /admin/users/{user_id}/status
- GET /admin/audit-logs
- POST /admin/security-policies

All endpoints shall enforce authentication and appropriate authorization.

---

# 8. Project Constraints

The project shall be developed within six days.

The initial implementation shall prioritize:

- Basic employee management.
- Basic leave management.
- HR document ingestion.
- Secure RAG.
- LangGraph agent.
- Cloak security gateway.
- Role-based authorization.
- Security audit logging.

The application shall use publicly available HR documentation as reference material and synthetic employee records.

The initial implementation shall not include:

- Payroll processing.
- Recruitment management.
- Performance evaluations.
- Biometric attendance.
- Advanced employee analytics.
- External HR software integrations.
- ML-based sensitivity classification.
- Complex multi-agent orchestration.

---

# 9. Acceptance Criteria

The system shall be considered functionally complete when:

1. Employees, HR personnel, and administrators can authenticate.
2. Users receive permissions according to their assigned roles.
3. Employees can view their own profiles and leave balances.
4. Employees can submit and view leave requests.
5. HR can manage employee records.
6. HR can approve and reject leave requests.
7. HR can upload HR policy documents.
8. The RAG system can answer policy questions with document citations.
9. Unauthorized document retrieval is prevented.
10. The AI agent can execute permitted HR operations.
11. Unauthorized agent tool calls are rejected by Cloak.
12. Malicious instructions embedded in retrieved documents cannot bypass authorization.
13. Security-relevant operations are recorded in audit logs.
14. Administrators can manage user roles and inspect audit logs.

---

# 10. Future Enhancements

- ML-based sensitivity classification.
- Advanced anomaly detection.
- Multiple specialized HR agents.
- Payroll and attendance integration.
- Advanced employee analytics.
- Integration with external HR management platforms.