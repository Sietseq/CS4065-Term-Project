# Contoso vacation portal

A fictional HR portal prototype for the CS4065 vacation-request onboarding study. See [PROJECT_SPEC.md](PROJECT_SPEC.md) for the full study design.

## Local setup

Use Node.js 24 LTS and npm. From the repository root:

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173. The API runs on http://127.0.0.1:3001. Vite proxies `/api` to the backend. On shells without PowerShell script restrictions, use `npm` instead of `npm.cmd`.

The UI does not require a running API or LLM. To run only the frontend:

```powershell
npm.cmd run build -w @contoso/shared
npm.cmd run dev -w @contoso/client
```

Optional API port configuration is documented in `.env.example`; copy it to `server/.env`. If changing the port, also update the Vite proxy. No API credentials or paid services are required.

## Prototype experience

The start screen at `/` contains only three equally styled buttons:

- Document learning (`/standard`)
- AI learning (`/assisted`)
- Assessment (`/assessment`)

All three currently open the same dashboard with identical visuals and behavior. The selected mode remains in the URL for later integration. Selecting a mode or exiting uses normal browser navigation; unsaved changes trigger the browser's leave-page warning. Handbook, AI guidance, assessment tasks, and mode-specific visuals are deferred.

Overview shows available, reserved, and annual leave. Vacation requests supports status filters, request details, create/review/confirm, and pending-request edits. All three modes reuse the same presentational components and workflow-state hook. Each mode creates its own independent hook instance, so navigating to a different mode resets the in-memory scenario. Policy functions, fictional seed data, and CSS remain shared. There is no assessment session or task gate yet.

The employee is Alex Morgan. The fixed study reference date is 2 November 2026; it is visible in the portal. The fictional allowance is 25 days. Seed requests reserve 8 days, leaving 17 available.

Requests are stored only in React memory. Refreshing, exiting, or starting a different mode restores the seed scenario. Exit warns if changes would be lost; navigation away from an unfinished form asks before discarding it. No requests are sent to an employer. Use fictional information only.

## Policy and structure

- `client/src/App.tsx`: three mode buttons and version selection.
- `client/src/DocumentLearning.tsx`, `AILearning.tsx`, `Assessment.tsx`: mode entry pages that compose shared UI components (mode-specific help, AI and assessment controls remain future work).
- `client/src/components/VacationPortal.tsx`: shared portal shell, navigation, top bar, and notifications.
- `client/src/components/vacation/`: reusable dashboard, request table/list, request details, form, review, and small UI components. `VacationScreens.tsx` chooses the active screen.
- `client/src/hooks/useVacationPortal.ts`: shared workflow state, navigation, form changes, and policy validation. A new hook instance is used on each page.
- `client/src/styles.css`: shared styling, with existing classes and instrumentation attributes preserved.
- `shared/src/policy.ts`: policy constants, calendar-date arithmetic, validation, request types, and fresh seed data.
- `server/`: Express scaffold with `GET /api/health` only.

Change `STUDY_POLICY.referenceDate` for a different fixed reference date, keeping seed dates aligned. Calendar calculations use date-only strings and UTC day arithmetic to avoid local timezone drift. Monday–Friday count inclusively; holidays are not excluded. Client validation checks notice, ordering, weekdays, overlaps, coverage, balance, and pending-only edits. Editing excludes the original request before checking overlap and balance and preserves its identifier.

## Checks

```powershell
node --test shared/policy.test.mjs
npm.cmd run typecheck
npm.cmd run build
```

The tests use Node 24's built-in TypeScript support with no additional test dependencies. They cover date validity, calendar boundaries, notice, overlap, balance, coverage, pending-only editing, and an in-memory create/edit flow. They are not browser tests.

Manually check all three start paths and direct URLs, keyboard focus, status filters, required-field errors, review/back/confirm, pending edits, approved/rejected read-only details, mode exit/reset, and narrow-screen layouts. Confirm that all three modes show the same dashboard and workflow, with no handbook, chat, or assessment task screens.

The root scripts compile shared code before its consumers. After changing shared code during development, rebuild `@contoso/shared` and restart development servers if necessary. Build output goes to ignored `client/dist`, `server/dist`, and `shared/dist`. The built API runs with `npm.cmd run start -w @contoso/server`; it does not serve the frontend.

## Remaining study integration

Document learning, AI learning, and assessment-specific experiences are deferred. This UI milestone does not implement backend request persistence or authoritative validation, live LLM calls, automatic hints/inactivity timers, assigned study conditions, backend assessment permissions, event logging, measured task success, timing, confidence, or exports.

There is no server chat endpoint or LLM configuration yet. Generic event collection and conversation storage are absent. Server-confirmed task completion, logging deduplication, and complete browser study-flow tests belong to later milestones. Do not collect study results using this prototype.
