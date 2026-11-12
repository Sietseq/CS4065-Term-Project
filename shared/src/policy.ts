export const STUDY_POLICY = { referenceDate: "2026-11-02", noticeDays: 5, annualAllowance: 25 };
export const EMPLOYEE = { id: "alex", name: "Alex Morgan", initials: "AM" };
export const COLLEAGUES = [
  { id: "jordan", name: "Jordan Lee" },
  { id: "sam", name: "Sam Rivera" },
  { id: "taylor", name: "Taylor Chen" },
];
export type RequestStatus = "pending" | "approved" | "rejected";
export interface VacationDraft { startDate: string; endDate: string; coverageId: string; note: string }
export interface VacationRequest extends VacationDraft { id: string; status: RequestStatus }
export interface ValidationIssue {
  code: "DATE" | "NOTICE" | "ORDER" | "WEEKDAYS" | "OVERLAP" | "BALANCE" | "COVERAGE" | "NOT_EDITABLE";
  field: "startDate" | "endDate" | "coverageId" | "form";
  message: string;
}
const DAY = 86_400_000;
export function calendarDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const milliseconds = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== value) return null;
  return milliseconds / DAY;
}
export function countWeekdays(startDate: string, endDate: string): number {
  const start = calendarDay(startDate), end = calendarDay(endDate);
  if (start === null || end === null || end < start) return 0;
  const total = end - start + 1;
  let days = Math.floor(total / 7) * 5;
  for (let i = 0; i < total % 7; i++) {
    const weekday = new Date((start + i) * DAY).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days++;
  }
  return days;
}
export function reservedDays(requests: VacationRequest[], excludeId?: string): number {
  return requests.reduce((sum, request) => request.id !== excludeId && request.status !== "rejected"
    ? sum + countWeekdays(request.startDate, request.endDate) : sum, 0);
}
export function validateVacation(
  draft: VacationDraft, requests: VacationRequest[], editingId?: string, policy = STUDY_POLICY,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (editingId && requests.find(request => request.id === editingId)?.status !== "pending")
    issues.push({ code: "NOT_EDITABLE", field: "form", message: "Only an existing pending request can be edited." });
  const start = calendarDay(draft.startDate), end = calendarDay(draft.endDate);
  if (start === null) issues.push({ code: "DATE", field: "startDate", message: "Enter a valid start date." });
  if (end === null) issues.push({ code: "DATE", field: "endDate", message: "Enter a valid end date." });
  const reference = calendarDay(policy.referenceDate);
  if (reference === null) throw new Error("Invalid study reference date");
  if (start !== null && start < reference + policy.noticeDays)
    issues.push({ code: "NOTICE", field: "startDate", message: "Start at least " + policy.noticeDays + " calendar days after " + policy.referenceDate + "." });
  if (start !== null && end !== null) {
    if (end < start) issues.push({ code: "ORDER", field: "endDate", message: "End date must be on or after the start date." });
    else {
      const days = countWeekdays(draft.startDate, draft.endDate);
      if (!days) issues.push({ code: "WEEKDAYS", field: "endDate", message: "Choose a period containing at least one weekday." });
      if (requests.some(request => request.id !== editingId && request.status !== "rejected"
        && draft.startDate <= request.endDate && draft.endDate >= request.startDate))
        issues.push({ code: "OVERLAP", field: "startDate", message: "These dates overlap a pending or approved request, including its weekends." });
      if (days > policy.annualAllowance - reservedDays(requests, editingId))
        issues.push({ code: "BALANCE", field: "endDate", message: "This request exceeds your available leave balance." });
    }
  }
  if (!COLLEAGUES.some(colleague => colleague.id === draft.coverageId) || draft.coverageId === EMPLOYEE.id)
    issues.push({ code: "COVERAGE", field: "coverageId", message: "Choose a coverage colleague other than yourself." });
  return issues;
}
export function saveVacation(requests: VacationRequest[], draft: VacationDraft, id: string, editingId?: string) {
  const issues = validateVacation(draft, requests, editingId);
  if (issues.length) return { requests, issues };
  if (!editingId && requests.some(request => request.id === id)) throw new Error("Request identifier already exists");
  const saved: VacationRequest = { ...draft, id: editingId ?? id, status: "pending" };
  return { issues, requests: editingId ? requests.map(request => request.id === editingId ? saved : request) : [saved, ...requests] };
}
export function createSeedRequests(): VacationRequest[] {
  return [
    { id: "VAC-1043", startDate: "2026-12-07", endDate: "2026-12-11", coverageId: "jordan", note: "A week away with family.", status: "pending" },
    { id: "VAC-1042", startDate: "2026-11-23", endDate: "2026-11-25", coverageId: "sam", note: "", status: "approved" },
    { id: "VAC-1041", startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "taylor", note: "Personal time.", status: "rejected" },
  ];
}
export const POLICY_SECTIONS = [
  { id: "dates", title: "Plan your time off", text: "Start at least " + STUDY_POLICY.noticeDays + " calendar days after the study reference date. Your end date must be on or after your start date. Dates are inclusive; Monday through Friday count as leave. Include at least one weekday. Public holidays are not excluded in this study." },
  { id: "balance", title: "Understand your balance", text: "Your fictional annual allowance is " + STUDY_POLICY.annualAllowance + " days. Pending and approved requests reserve leave; rejected requests do not. Requests must fit the available balance. When editing, the original reservation is released before evaluating the replacement." },
  { id: "overlap", title: "Check for overlapping dates", text: "Vacation cannot overlap another pending or approved request, including weekend dates within those periods. The original request is excluded from overlap checks when editing." },
  { id: "coverage", title: "Arrange coverage and submit", text: "Choose a coverage colleague other than yourself. A note is optional. Select Request vacation, enter your dates and coverage, and review the calculated weekdays before confirming." },
  { id: "editing", title: "Update a pending request", text: "Open a request from Vacation requests and select Edit request. Only pending requests can be edited. Confirming an edit preserves its identifier and pending status." },
];
