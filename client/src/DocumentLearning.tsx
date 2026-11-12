import { VacationPortal } from "./components/VacationPortal";
import { VacationScreens } from "./components/vacation/VacationScreens";
import { useVacationPortal } from "./hooks/useVacationPortal";

export function DocumentLearning({ onExit }: { onExit: () => void }) {
  const portal = useVacationPortal();
  return (
    <VacationPortal portal={portal} onExit={onExit}>
      <VacationScreens portal={portal} />
    </VacationPortal>
  );
}
