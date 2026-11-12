import type { RequestStatus } from "@contoso/shared";
import { statusLabel } from "./utils";

export function StatusBadge({ status }: { status: RequestStatus }) {
  return <span className={"status status-" + status}><span aria-hidden="true">●</span>{statusLabel(status)}</span>;
}
