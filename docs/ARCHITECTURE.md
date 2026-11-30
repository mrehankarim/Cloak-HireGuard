# Cloak and HireGuard AI: Project Architecture

HireGuard is a web application for employee self-service, HR review and policy search. Cloak is the authorization gateway between its conversational agent and the HR tools. The model can propose an operation; the backend derives the acting identity, decides whether the operation is permitted, executes an allowed handler and records the outcome.

## System layout

~~~text
Browser (Next.js UI)
  |  /api/v1/* via the Next.js proxy
  v
FastAPI: JWT validation, current account, role and resource checks
  |-- HR forms and dashboards --> HR services --> MongoDB
  |-- PDF upload --> local file --> text chunks --> embeddings --> Qdrant
  |-- Chat --> LangGraph planner (optional Groq)
                  |
                  v
             Cloak gateway ----> tool decision and audit event --> MongoDB
                  |
                  +-- approved self-service tool --> HR service --> MongoDB
                  +-- approved policy search --> role-filtered Qdrant query
                                                   |
                                             eligible excerpts + citations
~~~

“Approved” in this diagram means Cloak returned ALLOW. A REQUIRE_APPROVAL decision stops execution and directs a human to the review workflow.

## Components and responsibilities

| Component | Location inside the source folder | Responsibility |
|---|---|---|
| User interface | frontend/src/app, components, context | Role-specific navigation, login, chat, document upload, employee records, leave, support and administration. The assistant displays tool decisions and citations. |
| HTTP boundary | frontend/src/lib/api.ts, frontend/next.config.ts, backend/app/api | The client sends its bearer token to protected endpoints. FastAPI resolves the current database user and rejects a disabled account. Administrative and HR routes apply server-side role dependencies. |
| Agent and tools | backend/app/agent/graph.py and tools.py | Select tools, construct arguments, invoke the gateway and convert execution results into replies. Each tool has a registered name, input schema and handler where execution is supported. |
| Authorization | backend/app/security/cloak.py | Evaluate account state, tool registration, identity and ownership constraints, role policy and approval rules. Record allowed, denied and approval-required decisions. |
| Business services | backend/app/services | Apply ownership and HR workflow rules, persist operations, process PDFs and construct citations. The same service layer supports forms and agent tools. |
| Persistence and configuration | backend/app/db, models, schemas, core | MongoDB document models, Qdrant operations, input validation, authentication and environment settings. |

## Identity and permissions

Passwords use bcrypt. The backend issues a signed JWT with a subject, role claim and expiry. On protected requests it uses the subject to load the current user. For chat, it builds a trusted context containing that user’s current role and linked employee ID. Supplying a different identity as a tool argument cannot grant another user’s authority.

| Role | Typical permitted operations |
|---|---|
| Employee | Read own profile, balances, leave, tickets and chat sessions. Submit leave and support requests. Search active documents authorized for employees. |
| HR | Manage employee records and policies, review other employees’ leave, respond to tickets and retrieve HR-authorized material. A reviewer cannot decide their own leave. |
| Administrator | Manage users, account status, role–tool policies and audit records. Administrative access to an account does not imply that the account has a linked employee profile. |

Direct API routes check role and resource ownership. Assistant calls also consult Cloak’s role–tool policy. For example, disabling the balance tool for employees changes what the assistant may execute. The leave-balance form has its own authorization path.

## Request flow through the assistant

1. The chat route validates authentication, checks ownership of an existing session, and reconstructs up to ten recent messages. It passes the current user’s context separately from the conversation.
2. Pattern checks handle recognized prompt-disclosure requests. Explicit ticket commands and selected protected operations use deterministic routes. Other supported requests can be planned by Groq, with a local planner available when the provider is unavailable.
3. Cloak checks each proposed tool and its arguments before invoking its handler. An unknown tool, an identity mismatch or a forbidden target can be denied before policy lookup. Role–tool policies may be updated through the admin API.
4. For ALLOW, the handler calls the business service. For DENY or REQUIRE_APPROVAL, the requested operation stops. A successful ticket receipt uses the ID returned by the database. Policy-answer synthesis can use a model without tool bindings after retrieval.
5. The response contains the reply, tool events and citations. MongoDB stores the session under its owner. Audit events record actor, role, action or tool, target, decision, reason and timestamp. An execution failure after authorization is recorded in the reason and tool result.

**Example.** An employee’s leave submission creates a pending record. If HR asks the assistant to approve it, Cloak returns REQUIRE_APPROVAL. A separate authenticated HR action checks that the record is pending and belongs to someone else, then updates the decision and balance where applicable.

## Document ingestion and retrieval

An HR or admin user uploads a text-based PDF and selects its category and allowed roles. The backend stores the original file locally and the document metadata in MongoDB. It extracts text page by page, splits it into chunks of up to 800 characters with 100 characters of overlap, and embeds the chunks with all-MiniLM-L6-v2. Qdrant stores the 384-dimensional vectors alongside text, page, document, role, category and active-state metadata. A processing error leaves the document marked FAILED with a reason.

A policy query is embedded using the same model. Qdrant applies the caller’s role and the active flag during vector search, plus a category filter when supplied. The retrieval service applies its relevance threshold (0.26) and checks for instruction-like text. Matching chunks generate FLAGGED events and are excluded. The remaining excerpts carry document names and page numbers into the answer. Deactivation changes eligibility for future retrieval; prior chat messages remain stored.

## Data model and deployment

MongoDB links users to employees through the user ID. Leave and support records reference employee IDs, chat sessions reference their owner’s user ID, and security policies pair a role with a tool name. Document metadata links locally stored PDFs to vector chunks through a document ID. Audit records link decisions to an actor and, when available, the target resource.

The local deployment uses Next.js on port 3000, FastAPI on 8000, MongoDB on 27017 and Qdrant on 6333. The startup script provisions persistent Docker volumes for both databases and seeds demo accounts. The backend reads its signing key and connection settings from backend/.env. When Groq is enabled, messages and permitted context used for inference may be sent to the provider. The health route confirms that the API is reachable; sign-in and a cited policy query exercise the database and retrieval paths respectively.
