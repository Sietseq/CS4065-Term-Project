import { Suspense, lazy } from "react";
import { PanelErrorBoundary } from "./components/assistant/PanelErrorBoundary";
import {
  AGENT_HINT_FALLBACK,
  useStudySession,
} from "./components/assistant/useStudySession";
import { VacationPortal } from "./components/VacationPortal";
import { ScenarioExperience } from "./components/scenarios/ScenarioExperience";
import { useVacationPortal } from "./hooks/useVacationPortal";

/**
 * The companion panel is loaded on demand, so document learning and assessment never download the
 * chat code at all. That keeps their bundle small and makes assessment's isolation from assistance
 * a property of the build as well as of the server's session checks.
 */
const AssistantPanel = lazy(() =>
  import("./components/assistant/AssistantPanel").then((module) => ({
    default: module.AssistantPanel,
  })),
);

/** Assisted practice: the shared workflow plus the AI companion panel. */
export function AILearning({ onExit }: { onExit: () => void }) {
  const session = useStudySession("ai", "practice");
  const portal = useVacationPortal(session.sessionId);

  return (
    <VacationPortal
      portal={portal}
      onExit={onExit}
      companion={
        <PanelErrorBoundary sessionId={session.sessionId}>
          <Suspense
            fallback={
              <aside className="companion companion-loading">
                Loading assistant…
              </aside>
            }
          >
            <AssistantPanel
              sessionId={session.sessionId}
              sessionError={session.error}
              portal={portal}
              hints={session.hints ?? AGENT_HINT_FALLBACK}
              // The API keeps sessions in memory, so `npm run dev` restarts lose them. Recovering
              // automatically is a development convenience only: silently swapping sessions during
              // a study would split a participant's events across two session ids.
              onSessionLost={import.meta.env.DEV ? session.recover : undefined}
            />
          </Suspense>
        </PanelErrorBoundary>
      }
    >
      <ScenarioExperience
        portal={portal}
        sessionId={session.sessionId}
        phase="practice"
      />
    </VacationPortal>
  );
}
