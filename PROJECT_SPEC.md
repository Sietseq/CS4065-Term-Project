# Vacation Portal — Project Specification

## Purpose
Build a small fictional workplace portal to study whether AI-assisted learning prepares employees to submit and modify vacation requests more effectively than document-based onboarding. Keep the project focused on this workflow.

## Technology and structure
- Frontend: React, TypeScript, and Vite.
- Backend: Node.js, TypeScript, and Express.
- Use npm and a small workspace with client/, server/, and shared/ directories.
- Share policy definitions, validation rules, and event types where useful. Avoid unnecessary abstractions or services.
- Keep LLM API credentials on the backend in environment variables. Provide .env.example without credentials.
- Use fictional employees and opaque participant/session identifiers.

## Three portal modes
1. Standard (/standard): vacation workflow with onboarding documentation during guided practice.
2. AI-assisted (/assisted): the same workflow with a companion panel, conversation history, error hints, and inactivity prompts during guided practice.
3. Assessment (/assessment): the same workflow with a new comparable task, no documentation or AI assistance, and measurement controls.

Instrument all modes consistently. Record study condition (documentation or AI), phase (practice or assessment), task ID, and session ID separately from the displayed mode. Assessment retains the participant's assigned condition without exposing assistance. Task controls and measurement summaries belong outside the participant's workflow. Never render chat, hints, or policy help during assessment, and reject assessment chat requests on the server. Normal validation feedback remains identical in all modes.

## Portal experience
Use a fictional organization named Contoso. Include a dashboard with leave balance, a requests list with status filters, request details, and a create/edit form with a review step. Use realistic fictional seed requests with pending, approved, and rejected statuses. Provide clear loading, empty, success, and failure states. Support keyboard navigation and labeled controls.

The form contains leave type (vacation only for the initial scope), start date, end date, a required coverage colleague, and an optional note. Users review calculated leave days before confirming. Request details allow editing a pending request and returning to the list.

## Initial fictional policy
These are study design defaults, not real employment advice. Centralize them and reproduce them accurately in the onboarding documentation and assistant context.
- Dates are inclusive; Monday through Friday count as leave days. Ignore public holidays for the first version and state that in the documentation.
- Treat dates as calendar dates, not UTC timestamps. Use a fixed, visible study reference date for repeatable tasks.
- Start date must be at least five calendar days after the study reference date.
- End date must be on or after start date, and the period must contain at least one weekday.
- A request must not overlap another pending or approved request, including weekend dates inside those periods.
- Requested weekdays must fit the available leave balance.
- Pending and approved requests reserve leave; rejected requests do not. When editing, exclude the original request from overlap and balance calculations before evaluating its replacement.
- A coverage colleague is required and cannot be the requesting employee.
- Only pending requests can be edited. Preserve their identifier and pending status after editing.

The backend is authoritative for validation and balances. Return stable validation codes with user-readable messages. The frontend may use shared validation for immediate feedback.

## AI companion
The server sends the fictional policy, recent conversation history, task phase, and minimal current workflow state to the configured LLM. Treat participant text as untrusted input. The assistant explains policy and navigation, asks for clarification when context is insufficient, and acknowledges information not covered by policy. It must not submit or edit requests for the user or claim to have done so.

Use concise first hints with an explicit option for more explanation. Trigger automatic hints after a predefined validation error or 45 seconds without meaningful interaction. Make thresholds configurable, apply a 60-second automatic-hint cooldown, and suppress repeated hints for the same unresolved error. Pause inactivity detection while the page is hidden or an AI response is loading. Reset activity on meaningful interaction without logging every keystroke. Disable all hints and timers outside assisted practice.

Support loading, timeout, retry, and API failure states. Retrying chat must not duplicate messages. Keep the portal usable when the API fails. A development-only scripted fallback must be clearly labeled, explicitly enabled, and recorded in session metadata; never silently substitute it for real AI during a study.

## Interaction identifiers and logging
Give every meaningful interactive control a stable, descriptive data-testid and data-action attribute. Use semantic HTML, accessible names, and labels independently of these attributes. Examples: vacation-start-date, vacation-review, vacation-submit, vacation-edit, assistant-send, and assessment-start. Repeated rows use a stable request identifier rather than array position.

Use a typed event schema with eventId, eventName, schemaVersion, timestamp, sessionId, participantId, condition, phase, mode, taskId, and a small structured payload. Timestamp uses UTC ISO format. Use monotonic elapsed time for task duration within a page session. Include policy and application versions in session metadata.

Initial event names:
- session_started, task_started, task_completed, task_abandoned
- navigation_changed, control_activated, field_committed
- vacation_review_opened, vacation_request_submitted, vacation_request_updated
- validation_failed, documentation_opened
- assistant_message_sent, assistant_response_received, assistant_request_failed
- hint_shown, hint_expanded, confidence_submitted

Log committed field changes and meaningful actions, not raw keystrokes. Do not put notes, chat text, API keys, or names into generic interaction events. Record only field identifiers and permitted structured values needed for the study. Full conversation storage is off by default and requires a deliberate study configuration and consent process.

Send events to a local backend endpoint and persist them as append-only JSONL for the prototype. Deduplicate by eventId. Use a bounded client retry queue, show logging failure to the researcher, and do not silently mark incomplete records as complete. Provide researcher exports in JSON and CSV. Keep exports and study controls outside participant navigation; the local prototype is not a public production deployment.

## Study procedure and measurements
- Guided practice: both conditions receive comparable tasks, equal practice time, and the same underlying policy information.
- Every task has two steps: participants select all policy issues from a fixed list, then an exact correct answer reveals corrected details and unlocks the create or pending-edit workflow. Incorrect selections can be retried without answer-specific feedback.
- Submit issue answers and request forms to the server. The server checks expected saved request state before marking workflow completion; keep issue-identification and workflow outcomes separate.
- Assessment: reset to a predefined comparable scenario and remove assistance. Use task definitions with machine-checkable expected request state.
- Start timing when the participant explicitly begins and the task is available. Stop on the successful server-confirmed action that satisfies the task definition, not merely any submission.
- Record elapsed wall time without subtracting idle time. Record visibility changes and reload interruptions; flag interrupted sessions for review rather than fabricating continuous monotonic timing across reloads.
- Count an error when a participant attempts review or submission and validation fails. Assign an attempt ID so client/server reports of the same failure count once. Store individual validation codes separately, while the primary error metric counts failed attempts.
- Record a valid but task-incorrect submission separately as a task mismatch; it does not complete the task. Report validation errors and task mismatches separately and define any combined score before collecting data.
- Collect confidence after assessment on a 1–5 scale: "How confident are you that you could complete a similar vacation request without help?" Label both endpoints.
- Capture optional feedback on assistant usefulness after assisted practice, separately from confidence.
- Distinguish completed, abandoned, and interrupted tasks. Export raw events and a derived per-task summary.

## Implementation milestones
1. Scaffold workspace, shared types, fixed seed data, policy documentation, and environment example.
2. Implement dashboard, request list, submission/review, pending edits, and authoritative validation.
3. Add stable interaction attributes and reliable structured logging.
4. Add standard and assisted practice modes, backend LLM integration, and automatic hints.
5. Add assessment task definitions, isolation from assistance, measurements, confidence, and exports.
6. Verify the complete study flow and document local setup and reset instructions.

## Acceptance criteria
- All modes use the same request components and policy validation.
- Users can create a valid request and modify a pending request; invalid requests produce actionable feedback.
- Editing correctly recalculates the balance and excludes the original request from overlap checks.
- Every important control has stable identifiers and usable accessible semantics.
- Assisted practice supports questions, error hints, inactivity hints, and graceful API failure.
- Assessment offers no AI or documentation access through its UI or backend session permissions.
- Task completion requires the expected saved state; metrics and exports reproduce the recorded actions.
- Tests cover policy boundaries, edit accounting, assessment isolation, event deduplication, and one submission/edit study flow.
- Setup documentation explains commands, configuration, fictional policies, task reset, and measurement definitions.

## Implementation decisions

Recorded as agreed during implementation; they refine how the design above is built and do not
change the study design.

- The AI companion lives in its own `agent/` workspace rather than inside `server/`, so it can be
  tested and run on its own and its dependencies stay out of the API package. The server calls it
  through one function and owns the HTTP surface.
- LangChain JS v1 (`createAgent`) is the agent framework. The model is configured as a single
  `provider:model` string resolved by `initChatModel`, so changing provider between OpenAI and
  Anthropic is a configuration change with no separate code path.
- The assistant supports two paths behind one configuration switch: a tool-calling agent (default)
  and a single-pass retrieve-then-answer chain, sharing one prompt, retriever, and tool set.
- The assistant's tools are read-only by construction. There is no tool that can create, edit, or
  cancel a request, which is what enforces the rule that the assistant never acts for the user. One
  tool previews validation for hypothetical dates and states in its own output that nothing is saved.
- Retrieval is a local vector index: a sentence-transformer running inside Node for embeddings, and
  SQLite with the `sqlite-vec` extension for storage. This costs no tokens, needs no key, works
  offline, and is identical on every machine. The index is partitioned by record kind so that future
  conversation memory can share it; conversation storage remains off by default. A brute-force JSON
  index is used automatically if the extension cannot load.
- The corpus is `docs/onboarding-handbook.md` plus the canonical policy sections from `shared/`. The
  documentation and the assistant therefore state the same rules, and a test checks that the
  handbook's policy numbers match the policy constants.
- Assistant replies are streamed to the client as server-sent events over POST, so the companion
  panel can render tokens as they arrive.
- Study condition and phase live in a server-side session record, and assistance requires both the
  AI condition and the practice phase. The URL and the request body are not trusted for this; the
  agent additionally refuses an assessment turn as an independent second guard.

## Out of scope
Full HR onboarding, payroll, real employee accounts, production authentication, manager approval workflows, calendar integrations, holiday calendars, and automated AI actions. Do not add these without an explicit scope change.
