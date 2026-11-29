import { VacationPortal } from "./components/VacationPortal";
import { ScenarioExperience } from "./components/scenarios/ScenarioExperience";
import { useVacationPortal } from "./hooks/useVacationPortal";
import { useStudySession } from "./components/assistant/useStudySession";

export function Assessment({ onExit }: { onExit: () => void }) {
  const session = useStudySession(null, "assessment");
  const portal = useVacationPortal(session.sessionId, true);
  return (
    <VacationPortal portal={portal} onExit={onExit} sessionStatus={session}>
      <ScenarioExperience portal={portal} sessionId={session.sessionId} phase="assessment" />
    </VacationPortal>
  );
}
