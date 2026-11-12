import { COLLEAGUES, type RequestStatus, type VacationDraft } from "@contoso/shared";

/** Keep study instrumentation identifiers consistent across all modes. */
export const attrs = (id: string, action = id) => ({
  "data-testid": id,
  "data-action": action,
});

export const statusLabel = (status: RequestStatus) =>
  status.charAt(0).toUpperCase() + status.slice(1);

export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));

export const colleagueName = (id: string) =>
  COLLEAGUES.find((colleague) => colleague.id === id)?.name ?? "Not selected";

export const blankDraft = (): VacationDraft => ({
  startDate: "", endDate: "", coverageId: "", note: "",
});
