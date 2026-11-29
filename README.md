# Contoso vacation portal

A fictional HR portal prototype for the CS4065 vacation-request onboarding study. See
[PROJECT_SPEC.md](PROJECT_SPEC.md) for the full study design.

## Requirements

- **Node.js 24 LTS or newer** and npm. The project uses Node's built-in TypeScript support and
  `node:sqlite` extension loading, both of which need 24+.
- No paid service is required to run the portal. The AI companion needs one API key; everything
  else, including retrieval, runs locally.

## Local setup

Commands are the same on every platform apart from how the shell is invoked and how files are
copied. Pick your own block.

**Windows (PowerShell)**

```powershell
npm.cmd ci
Copy-Item .env.example server\.env
npm.cmd run agent:ingest
npm.cmd run dev
```

**macOS**

```bash
npm ci
cp .env.example server/.env
npm run agent:ingest
npm run dev
```

**Linux**

```bash
npm ci
cp .env.example server/.env
npm run agent:ingest
npm run dev
```

Then open <http://localhost:5173>. The API runs on <http://127.0.0.1:3001> and Vite proxies `/api`
to it.

Notes on those commands:

- Use `npm ci`, not `npm install`. It installs exactly what `package-lock.json` records, which is
  what keeps everyone on the same versions — `@assistant-ui/react` and `react-markdown` are pinned
  to exact versions because they are pre-1.0. Use `npm install` only when deliberately adding or
  changing a dependency.
- **npm 12 and newer** blocks package install scripts and will print a warning naming
  `onnxruntime-node`, `esbuild`, and `protobufjs`. This is expected and everything works with them
  blocked, verified on Linux. Only if the embedding model fails to load, run
  `npm install-scripts approve onnxruntime-node` and then `npm ci` again.
- On Windows, use `npm.cmd` if PowerShell's execution policy blocks the `npm` shim. Otherwise plain
  `npm` is fine.
- `npm run agent:ingest` builds the local search index and is only needed for the AI companion. It
  downloads a ~30 MB embedding model on first run and then works offline. Re-run it after editing
  anything in `docs/` or the policy in `shared/src/policy.ts`.

The portal itself does not need the API, the index, or an LLM. To run only the frontend:

```bash
npm run build -w @contoso/shared
npm run dev -w @contoso/client
```

## Configuring the AI companion

Copy `.env.example` to `server/.env` and set one key. Every value is documented in that file.

```ini
ASSISTANT_MODEL=openai:gpt-4.1-mini
OPENAI_API_KEY=sk-...
```

Switching provider is a configuration change only, with no code edit:

```ini
# Anthropic
ASSISTANT_MODEL=anthropic:claude-sonnet-4-5
ANTHROPIC_API_KEY=sk-ant-...
```

```ini
# Google AI Studio (Gemini), which has a free tier
ASSISTANT_MODEL=google-genai:gemini-3.6-flash
GOOGLE_API_KEY=...
```

Three providers are installed and work with both assistant modes: `openai:*`, `anthropic:*`, and
`google-genai:*`. Adding another is `npm install @langchain/<provider> -w @contoso/agent` plus the
`provider:model` string; `initChatModel` resolves the rest.

### Notes on the Gemini free tier

Pick the model with care. The newest Gemini ids are often saturated on the free tier: measured on
one key, `gemini-3.8-flash`, `gemini-3.7-flash`, and `gemini-flash-latest` all returned "This model
is currently experiencing high demand" (one took 76 seconds before failing), while
`gemini-3.6-flash` answered in ~1.3 s, `gemini-3.5-flash` in ~2.2 s, and `gemini-3.5-flash-lite` in
~0.7 s. Availability shifts, so confirm against your own key before a study run:

```bash
# List the models your key can use. Keeps the key out of the URL and out of shell history files.
curl -s -H "x-goog-api-key: $GOOGLE_API_KEY" \
  "https://generativelanguage.googleapis.com/v1beta/models" \
  | grep -o '"name": "models/[^"]*"'
```

Being listed is not the same as being usable: `gemini-2.5-flash` still appears in that list but now
returns "no longer available". Send one test prompt to a candidate model before relying on it.

Two things to weigh before using a free tier to collect data:

- **Rate limits.** Free tiers cap requests per minute, and automatic hints add requests the
  participant did not ask for. A limit breach surfaces as `ASSISTANT_UNAVAILABLE` with a **Try
  again** button, so the portal keeps working, but a participant hitting it mid-task is a data
  quality problem. Raising `ASSISTANT_INACTIVITY_MS` and the hint cooldown reduces the request rate.
- **Data use.** Free consumer tiers often reserve the right to use submitted prompts to improve the
  product, whereas paid tiers typically do not. Participants type free text into this panel, so
  check the current terms for your key and reflect the answer in your consent form. If that is a
  problem, use a paid key or keep the assistant on the scripted development fallback for pilots.

Retrieval never calls a paid API. It embeds the corpus with a sentence-transformer that runs inside
Node, so only the chat model costs tokens. Set `ASSISTANT_EMBEDDINGS=openai` to compare against
hosted embeddings.

Both assistant modes use that same local index: `agent` reaches it through the
`search_onboarding_docs` tool and `chain` queries it directly, but the embedding model, the
`sqlite-vec` file, and the score threshold are shared. The one difference is the query text — the
agent searches with a query the model formulates, while the chain searches with the participant's
own words — so the two modes can surface slightly different passages from the same index.

Without a key you can still exercise the plumbing by setting `ASSISTANT_DEV_FALLBACK=true`, which
enables a scripted responder. It is never enabled implicitly, every reply it produces is labelled as
scripted, and its use is recorded in the session metadata. Do not use it to collect study data.

To ask the agent something without opening the UI:

```bash
npm run agent:ask -- "how much notice do I need?"
npm run agent:ask -- "can I change a request I already sent?" --state --chain
```

## Prototype experience

The start screen at `/` contains only three equally styled buttons:

- Document learning (`/standard`)
- AI learning (`/assisted`)
- Assessment (`/assessment`)

Each practice condition uses the same four scenarios and allows retries. Assessment accepts the first policy answer and opens the task without correctness feedback. Each scenario begins with fresh requests.

Overview shows available, reserved, and annual leave. Vacation requests supports status filters,
request details, create/review/confirm, and pending-request edits. All three modes reuse the same
presentational components and workflow-state hook. Each scenario starts with its own seeded request state. Policy functions, fictional seed data, and CSS remain shared.

The employee is Alex Morgan. The fixed study reference date is 2 November 2026; it is visible in the
portal. The fictional allowance is 25 days. Seed requests reserve 8 days, leaving 17 available.

Requests and task progress are stored in server memory per study session. The API restart clears sessions and requests. Starting practice creates a fresh seeded session; assessment reuses that session and resets the request seed when the server changes its phase to assessment. Refreshing the assessment page can resume server-held task state while the API remains running. No requests are sent to an employer. Use fictional information only.

## Structure

- `client/src/App.tsx`: three mode buttons and version selection.
- `client/src/DocumentLearning.tsx`, `AILearning.tsx`, `Assessment.tsx`: mode entry pages that
  compose shared UI components (mode-specific help, AI, and assessment controls remain future work).
- `client/src/components/VacationPortal.tsx`: shared portal shell, navigation, top bar, and
  notifications.
- `client/src/components/vacation/`: reusable dashboard, request table/list, request details, form,
  review, and small UI components. `VacationScreens.tsx` chooses the active screen.
- `client/src/hooks/useVacationPortal.ts`: shared workflow state, navigation, form changes, and
  policy validation.
- `shared/src/policy.ts`: policy constants, calendar-date arithmetic, validation, request types, and
  fresh seed data. This is the single source of truth for the fictional policy.
- `client/src/components/assistant/`: the AI companion panel. `AssistantPanel.tsx` renders the
  thread through assistant-ui's external-store runtime; `useAssistantChat.ts` owns the conversation,
  retry, and streaming; `useHintTriggers.ts` arms the automatic hints over the pure decision logic in
  `hintPolicy.ts`; `assistantApi.ts` is the only place that speaks to the assistant endpoints; and
  `studyEvents.ts` is the single seam for study instrumentation.
- `agent/`: the LangChain agent, local retrieval, and prompts. See [agent/README.md](agent/README.md).
- `docs/onboarding-handbook.md`: the fictional onboarding material, and the corpus the agent
  retrieves from.
- `server/`: Express API. `GET /api/health`, the session routes, and the assistant routes.

Change `STUDY_POLICY.referenceDate` for a different fixed reference date, keeping seed dates
aligned. Calendar calculations use date-only strings and UTC day arithmetic to avoid local timezone
drift. Monday–Friday count inclusively; holidays are not excluded.

## The AI companion panel

The panel appears only in AI learning, as a persistent right rail beside the workflow, so guidance
can be read while the form is being filled. Document learning and assessment render no panel and,
because it is a lazily loaded chunk, never download its code at all.

The chat UI is built on [assistant-ui](https://www.assistant-ui.com) with its **external-store
runtime**: the library renders the thread and composer, while the messages array, message identity,
retry, and streaming stay in `useAssistantChat.ts`. That keeps the study's instrumentation and hint
behaviour under our control rather than inside a library's model.

`@assistant-ui/react` is pinned to an exact version (no `^`) because it is pre-1.0 and its types
carry `unstable_*` fields that may change in any release. Commit `package-lock.json` and have
teammates install with `npm ci` so the whole tree, including transitive versions, is reproducible.

Automatic hints follow the spec: one after a validation failure, one after `ASSISTANT_INACTIVITY_MS`
of inactivity, a `ASSISTANT_HINT_COOLDOWN_MS` cooldown between them, no repeat for the same
unresolved error, and no timers at all outside assisted practice. Inactivity detection pauses while
the tab is hidden or a response is loading. Only committed interactions reset the idle clock; no
keystrokes are recorded.

Assistant answers render as markdown, so **bold** control names and numbered steps appear as
formatting rather than raw `**` syntax, and the system prompt tells the model to use only that much.
The element set is deliberately narrow, because assistant output is shaped by text the participant
typed: raw HTML is never rendered, links render as plain text rather than anchors, images are
dropped, and headings collapse to emphasised text. Participant messages are never treated as
markdown — what they typed is what the panel shows, matching what the study records.

While the agent is working, the panel shows what it is doing ("Looking up the handbook…") from the
`tool` events on the stream, rather than a bare "Thinking…". The panel is also wrapped in an error
boundary: if the chat library throws, the failure stays inside the panel and the vacation workflow
and the participant's session survive.

Stable identifiers on the panel: `assistant-panel`, `assistant-input`, `assistant-send`,
`assistant-cancel`, `assistant-retry`, `assistant-expand`, `assistant-citations`, and
`assistant-message-user` / `assistant-message-assistant` on turns, plus `assistant-progress` on the
working indicator.

## API

| Route                         | Purpose                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /api/health`             | Liveness check.                                                                                         |
| `POST /api/session`           | Creates a session with an assigned `condition` (`documentation` or `ai`). Returns an opaque session id. |
| `GET /api/session/:id`        | Reads session metadata, including phase and whether the scripted fallback was used.                     |
| `POST /api/session/:id/phase` | Moves a session between `practice` and `assessment`.                                                    |
| `GET /api/assistant/config`   | Hint thresholds and assistant mode. Never returns credentials.                                          |
| `POST /api/assistant/chat`    | One assistant turn, streamed as server-sent events.                                                     |

The chat endpoint streams `token`, `tool`, `done`, and `error` events. A client reads it with `fetch`
and a stream reader rather than `EventSource`, because the request is a POST.

Assistance requires **both** the `ai` condition and the `practice` phase, and that decision is made
from the server's own session record. A client that navigates to `/assisted`, or that posts
`phase: "practice"`, still gets `403 ASSISTANCE_NOT_PERMITTED`. The agent refuses an assessment turn
independently as a second guard.

## Checks

Identical on all three platforms, except for `npm.cmd` on Windows if needed:

```bash
npm run typecheck     # all four workspaces
npm test              # policy tests and agent tests
npm run build         # shared, agent, client, server
```

`npm test` runs 37 tests with no network access and no API key: policy date/balance boundaries and
edit accounting, hint thresholds/cooldown/suppression with a controlled clock, corpus chunking and
handbook/policy agreement, vector-store ranking and partition behavior, and the assistant's
assessment refusal, read-only tool inventory, input bounding, history limit, and streaming. They are
not browser tests; the panel has unit coverage for its message conversion but no DOM test yet.

Manually check all three start paths and direct URLs, keyboard focus, status filters, required-field
errors, review/back/confirm, pending edits, approved/rejected read-only details, mode exit/reset, and
narrow-screen layouts.

The root scripts compile `@contoso/shared` and `@contoso/agent` before their consumers. After
changing shared or agent code during development, rebuild and restart the dev servers if necessary.
Build output goes to ignored `dist` directories, and the vector index to ignored `agent/.index/`.

## Resetting

- **Portal data**: refresh the page. Requests live in React memory only.
- **Sessions**: restart the API. The session registry is in memory.
- **Search index**: delete `agent/.index/` and run `npm run agent:ingest` again.

## Remaining study integration

Assign eight participants per condition externally. Use the same tab and API process throughout each session. Finish practice, return home, then select Assessment. Each evaluation results row includes seconds spent on the portal assignment through the first saved request or skip. A reload during this interval marks the duration interrupted. Rejected reviews and saves each count as one validation failure. A saved request that misses the assignment adds one incorrect save. The JSON includes both counts and total mistakes. Practice is untimed.

One exact first policy answer earns one point. The first policy-valid saved action earns one task point if the operation, dates, colleague and persisted request match the assignment. Skips and incorrect saves earn zero task points. Both denominators are four. After the common questionnaire, open researcher results and download JSON before restarting the API. The 15–20 minute target requires pilot verification. The experiment measures immediate independent performance.
