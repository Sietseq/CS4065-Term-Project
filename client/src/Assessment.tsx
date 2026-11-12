import { VacationPortal } from "./components/VacationPortal";

export function Assessment({ onExit }: { onExit: () => void }) {
  return <VacationPortal onExit={onExit} />;
}
