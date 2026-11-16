import { VacationPortal } from "./components/VacationPortal";
import { DocumentationPanel } from "./components/DocumentationPanel";
import { ScenarioExperience } from "./components/scenarios/ScenarioExperience";
import { useVacationPortal } from "./hooks/useVacationPortal";
import { useStudySession } from "./components/assistant/useStudySession";

export function DocumentLearning({ onExit }: { onExit: () => void }) {
  const session = useStudySession("documentation", "practice");
  const portal = useVacationPortal(session.sessionId);
  return (
    <VacationPortal
      portal={portal}
      onExit={onExit}
      sessionStatus={session}
      companion={<DocumentationPanel />}
    >
      <ScenarioExperience
        portal={portal}
        sessionId={session.sessionId}
        phase="practice"
      />
    </VacationPortal>
  );
}
