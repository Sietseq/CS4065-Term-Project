import { VacationPortal } from "./components/VacationPortal";
import { VacationScreens } from "./components/vacation/VacationScreens";
import { useVacationPortal } from "./hooks/useVacationPortal";
import { useStudySession } from "./components/assistant/useStudySession";

export function Assessment({ onExit }: { onExit: () => void }) {
  const portal = useVacationPortal();
  const session = useStudySession(null, "assessment");
  return (
    <VacationPortal portal={portal} onExit={onExit} sessionStatus={session}>
      <VacationScreens portal={portal} />
    </VacationPortal>
  );
}
