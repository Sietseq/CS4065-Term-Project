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

Retain the externally assigned condition during assessment. All scenarios use the same normal portal validation.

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

## Pilot protocol

Researchers assign 16 participants equally across conditions. Participants choose the assigned practice mode on the existing homepage. Both modes use four identical practice scenarios. Keep only transient workflow state and allow retries. Return to the homepage to start immediate, unassisted assessment in the same session. Do not collect practice measurements, interaction events or conversations.

Use eight scenarios in total. Both phases cover notice and coverage, overlap and balance during a pending edit, reversed dates and weekend-only requests. Use different workplace details and order during assessment. Start each scenario with fresh seed requests. The design target is 15–20 minutes.

In assessment, score the first select-all submission by exact set equality and unlock the portal regardless of correctness. Preserve normal policy validation. Finalize the task at the first policy-valid save and score its persisted action, dates, coverage, identity and status. Allow an explicit skip after the policy question. Keep all four assigned scenarios in both accuracy denominators. Withhold scores until the researcher handoff.

Measure evaluation portal time from the visible assignment's start notification until the server confirms a save or accepts a skip. Include idle time. A page reload during the task marks timing interrupted and exports null seconds. Count each rejected review or save once, even when it violates several rules. A valid save that misses the assignment adds one incorrect save. Export both counts and their sum per scenario. A skip retains the mistakes already made.

Collect three seven-point agreement ratings on ease, support helpfulness, and overall satisfaction, plus optional feedback. Export the condition, opaque participant ID, ordered scenario outcomes, counts, percentages and questionnaire as JSON. Export before restarting the API. This design measures immediate knowledge acquisition and independent task performance.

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
