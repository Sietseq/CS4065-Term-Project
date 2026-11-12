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
npm.cmd install
npm.cmd install-scripts approve onnxruntime-node
Copy-Item .env.example server\.env
npm.cmd run agent:ingest
npm.cmd run dev
```

**macOS**

```bash
npm install
npm install-scripts approve onnxruntime-node
cp .env.example server/.env
npm run agent:ingest
npm run dev
```

**Linux**

```bash
npm install
npm install-scripts approve onnxruntime-node
cp .env.example server/.env
npm run agent:ingest
npm run dev
```

Then open <http://localhost:5173>. The API runs on <http://127.0.0.1:3001> and Vite proxies `/api`
to it.

Notes on those commands:

- `npm install-scripts approve onnxruntime-node` is needed on **npm 12 and newer**, which blocks
  package install scripts by default. Without it the local embedding runtime may fall back to a
  slower backend. On older npm versions the command does not exist; skip it.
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
ASSISTANT_MODEL=anthropic:claude-sonnet-4-5
ANTHROPIC_API_KEY=sk-ant-...
```

Retrieval never calls a paid API. It embeds the corpus with a sentence-transformer that runs inside
Node, so only the chat model costs tokens. Set `ASSISTANT_EMBEDDINGS=openai` to compare against
hosted embeddings.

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

All three currently open the same dashboard with identical visuals and behavior. The selected mode
remains in the URL for later integration. Selecting a mode or exiting uses normal browser
navigation; unsaved changes trigger the browser's leave-page warning. The handbook panel, the chat
panel, assessment task screens, and mode-specific visuals are still deferred.

Overview shows available, reserved, and annual leave. Vacation requests supports status filters,
request details, create/review/confirm, and pending-request edits. All three modes reuse the same
presentational components and workflow-state hook. Each mode creates its own independent hook
instance, so navigating to a different mode resets the in-memory scenario. Policy functions,
fictional seed data, and CSS remain shared.

The employee is Alex Morgan. The fixed study reference date is 2 November 2026; it is visible in the
portal. The fictional allowance is 25 days. Seed requests reserve 8 days, leaving 17 available.

Requests are stored only in React memory. Refreshing, exiting, or starting a different mode restores
the seed scenario. No requests are sent to an employer. Use fictional information only.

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
- `agent/`: the LangChain agent, local retrieval, and prompts. See [agent/README.md](agent/README.md).
- `docs/onboarding-handbook.md`: the fictional onboarding material, and the corpus the agent
  retrieves from.
- `server/`: Express API. `GET /api/health`, the session routes, and the assistant routes.

Change `STUDY_POLICY.referenceDate` for a different fixed reference date, keeping seed dates
aligned. Calendar calculations use date-only strings and UTC day arithmetic to avoid local timezone
drift. Monday–Friday count inclusively; holidays are not excluded.

## API

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Liveness check. |
| `POST /api/session` | Creates a session with an assigned `condition` (`documentation` or `ai`). Returns an opaque session id. |
| `GET /api/session/:id` | Reads session metadata, including phase and whether the scripted fallback was used. |
| `POST /api/session/:id/phase` | Moves a session between `practice` and `assessment`. |
| `GET /api/assistant/config` | Hint thresholds and assistant mode. Never returns credentials. |
| `POST /api/assistant/chat` | One assistant turn, streamed as server-sent events. |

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

`npm test` runs 27 tests with no network access and no API key: policy date/balance boundaries and
edit accounting, corpus chunking and handbook/policy agreement, vector-store ranking and partition
behavior, and the assistant's assessment refusal, read-only tool inventory, input bounding, history
limit, and streaming. They are not browser tests.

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

The agent and its endpoint exist, but the client does not use them yet. Still to do: the chat panel
and handbook panel in the UI, automatic error and inactivity hints wired to the configured
thresholds and cooldown, condition assignment in the client, the typed event schema and JSONL event
collection, task definitions with machine-checkable expected state, timing, confidence capture, and
researcher exports. Do not collect study results using this prototype yet.
