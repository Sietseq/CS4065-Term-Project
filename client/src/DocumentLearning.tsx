import { VacationPortal } from "./components/VacationPortal";

export function DocumentLearning({ onExit }: { onExit: () => void }) {
  return <VacationPortal onExit={onExit} />;
}
