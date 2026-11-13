import { VacationPortal } from "./components/VacationPortal";
import { DocumentationPanel } from "./components/DocumentationPanel";
import { VacationScreens } from "./components/vacation/VacationScreens";
import { useVacationPortal } from "./hooks/useVacationPortal";
import { useStudySession } from "./components/assistant/useStudySession";

export function DocumentLearning({ onExit }: { onExit: () => void }) {
  const portal = useVacationPortal();
  const session = useStudySession("documentation", "practice");
  return (
    <VacationPortal portal={portal} onExit={onExit} companion={<DocumentationPanel />}>
      <VacationScreens portal={portal} />
    </VacationPortal>
  );
}
