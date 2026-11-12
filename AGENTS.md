# Agent Instructions

## Project objective
Implement the vacation-request onboarding study described in PROJECT_SPEC.md. Read that file before implementation. Keep work focused on a small React/Vite frontend and Node.js backend, with standard practice, AI-assisted practice, and unassisted assessment modes.

## Working approach
- Inspect existing files before modifying them and preserve unrelated user changes.
- Prefer simple TypeScript modules and a small dependency set. Follow established repository conventions once present.
- Keep workflow components, policy validation, and seed data shared across modes; avoid three separate applications.
- Do not add unrelated HR features or production infrastructure.
- Document material assumptions and update PROJECT_SPEC.md when an authorized implementation decision changes the design.
- Follow the current session's tool approval and filesystem rules. This file does not grant permission or override those rules.

## Suggested layout
- client/: React UI, accessible portal controls, chat panel, event client, and mode-specific composition.
- server/: request API, authoritative validation, session configuration, assistant endpoints, logging, and export endpoints.
- agent/: the LangChain agent, local retrieval index, prompts, and read-only tools. The server calls it through `createAssistant` and owns the HTTP surface.
- shared/: policy constants, date calculations, validation codes, request/task types, and event schemas.
- docs/: fictional onboarding material and study operation instructions.

## Portal correctness
- Keep policy rules centralized and use calendar-date arithmetic without timezone drift.
- Use a configurable fixed study reference date and repeatable seed scenarios.
- Validate mutations on the server even when the client already validates them.
- When editing, exclude the original request from overlap checks and reserved leave before evaluating the replacement.
- Preserve request identifiers. Only pending requests are editable.
- Keep business rules and normal validation feedback identical across study conditions.
- Use server-confirmed saved state to determine task success.

## UI and interaction tracking
- Use semantic HTML, visible labels, keyboard support, and clear focus states.
- Give every meaningful interactive control stable data-testid and data-action values. Use descriptive names such as vacation-submit or assistant-send.
- Identify repeated controls with stable domain IDs; never use array indexes as identity.
- Keep identifiers stable when changing visual styling. Update dependent tests intentionally when behavior changes.
- Emit typed events through one event client. Avoid scattered ad hoc logger implementations.
- Log meaningful actions and committed changes, not raw keystrokes or unnecessary personal/free-text content.
- Include task, phase, condition, and session context. Deduplicate event retries by eventId and validation reports by attempt ID.
- Keep researcher instrumentation out of the participant workflow.

## AI behavior and boundaries
- Call the LLM only from the backend; never expose credentials through Vite variables or client bundles.
- Supply canonical fictional policy and minimal relevant workflow state. Keep conversation history bounded.
- Treat chat input as untrusted and constrain the assistant to explanation and guidance.
- The assistant must not execute portal mutations or claim to have completed them.
- Implement brief hints, explicit expansion, configurable inactivity thresholds, and cooldowns.
- Disable assistance in assessment in both frontend rendering and backend session checks. Do not rely solely on a URL flag supplied by the client.
- Handle timeouts and API errors without blocking the portal. Clearly label any explicitly enabled development fallback and log its use.

## Measurement integrity
- Instrument every mode consistently and retain assigned study condition during assessment.
- Follow PROJECT_SPEC.md for timing, failed-attempt counting, task mismatches, confidence, and interrupted sessions.
- Do not mark a task complete merely because a request was submitted; evaluate the task's expected persisted state.
- Keep raw events available alongside derived summaries. Version schemas and policy/task definitions.
- Do not silently drop events or fabricate measurements. Flag interrupted or incomplete sessions.
- Store fictional data and opaque participant IDs. Keep full conversation storage off by default.

## Validation
- Run checks appropriate to the changes: type checking, build, and relevant tests when available.
- Prioritize meaningful tests for date and balance boundaries, overlap, pending-only edits, assessment assistance isolation, logging deduplication, and the complete submit/edit flow.
- Test the inactivity and cooldown behavior using controlled timers when implementing prompts.
- Do not add tests that merely repeat implementation details or test trivial styling.
- Report exactly which checks ran and any limitations; do not claim a test passed without running it.

## Configuration and handoff
- Keep secrets out of source control, logs, exports, and screenshots. Add placeholder configuration to .env.example.
- Document local startup commands, LLM configuration, seed/reset behavior, modes, and study exports in README.md.
- Avoid introducing a paid provider requirement without documenting it and allowing the non-AI portal to run independently.
- At handoff, summarize implemented behavior, validation performed, and material remaining work.
