import type { VacationDraft, VacationRequest, ValidationIssue } from "./policy.js";

export type ScenarioMode = "create" | "edit";
export type ScenarioPhase = "practice" | "assessment";

export interface VacationScenario {
  id: string;
  version: 1;
  mode: ScenarioMode;
  phase: ScenarioPhase;
  title: string;
  prompt: string;
  issueChoices: readonly { code: ValidationIssue["code"]; label: string }[];
  expectedIssueCodes: readonly ValidationIssue["code"][];
  initial: VacationDraft;
  corrected: VacationDraft;
  requestId?: string;
  expectedSaved: Pick<VacationRequest, "startDate" | "endDate" | "coverageId" | "status">;
}

export const SCENARIO_ISSUE_CHOICES = [
  { code: "NOTICE", label: "The request does not give enough notice." },
  { code: "ORDER", label: "The end date is before the start date." },
  { code: "WEEKDAYS", label: "The period contains no weekdays." },
  { code: "OVERLAP", label: "The dates overlap a pending or approved request." },
  { code: "BALANCE", label: "The request exceeds the available leave balance." },
  { code: "COVERAGE", label: "The coverage colleague is missing or invalid." },
] as const satisfies readonly { code: ValidationIssue["code"]; label: string }[];

export const VACATION_SCENARIOS: readonly VacationScenario[] = [
  {
    id: "practice-create-v1", version: 1, mode: "create", phase: "practice",
    title: "Review a new vacation request",
    prompt: "You want to request November 5�6, 2026, and selected yourself for coverage. Identify any policy issues. If you identify them all, use the corrected details to submit the request.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["NOTICE", "COVERAGE"],
    initial: { startDate: "2026-11-05", endDate: "2026-11-06", coverageId: "alex", note: "" },
    corrected: { startDate: "2026-11-09", endDate: "2026-11-10", coverageId: "jordan", note: "" },
    expectedSaved: { startDate: "2026-11-09", endDate: "2026-11-10", coverageId: "jordan", status: "pending" },
  },
  {
    id: "practice-edit-v1", version: 1, mode: "edit", phase: "practice",
    title: "Review a change to a pending request",
    prompt: "Your pending request VAC-1043 is being changed to November 22�26, 2026. Identify any policy issues. If you identify them all, use the corrected dates to update that request.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["OVERLAP"], requestId: "VAC-1043",
    initial: { startDate: "2026-11-22", endDate: "2026-11-26", coverageId: "jordan", note: "A week away with family." },
    corrected: { startDate: "2026-11-09", endDate: "2026-11-13", coverageId: "jordan", note: "A week away with family." },
    expectedSaved: { startDate: "2026-11-09", endDate: "2026-11-13", coverageId: "jordan", status: "pending" },
  },
  {
    id: "assessment-create-v1", version: 1, mode: "create", phase: "assessment",
    title: "Assess a new vacation request",
    prompt: "You want to request November 4�6, 2026, and selected yourself for coverage. Identify any policy issues. If you identify them all, use the corrected details to submit the request.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["NOTICE", "COVERAGE"],
    initial: { startDate: "2026-11-04", endDate: "2026-11-06", coverageId: "alex", note: "" },
    corrected: { startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "sam", note: "" },
    expectedSaved: { startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "sam", status: "pending" },
  },
  {
    id: "assessment-edit-v1", version: 1, mode: "edit", phase: "assessment",
    title: "Assess a change to a pending request",
    prompt: "Your pending request VAC-1043 is being changed to November 22 to 24, 2026. Identify any policy issues. If you identify them all, use corrected dates to update that request.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["OVERLAP"], requestId: "VAC-1043",
    initial: { startDate: "2026-11-22", endDate: "2026-11-24", coverageId: "jordan", note: "A week away with family." },
    corrected: { startDate: "2026-11-16", endDate: "2026-11-20", coverageId: "jordan", note: "A week away with family." },
    expectedSaved: { startDate: "2026-11-16", endDate: "2026-11-20", coverageId: "jordan", status: "pending" },
  },
];

export function getVacationScenario(id: string): VacationScenario | undefined {
  return VACATION_SCENARIOS.find(scenario => scenario.id === id);
}

export function scenarioIssuesAreCorrect(scenario: VacationScenario, selectedCodes: readonly string[]): boolean {
  const selected = new Set(selectedCodes);
  const expected = new Set(scenario.expectedIssueCodes);
  return selected.size === selectedCodes.length && selected.size === expected.size && [...expected].every(code => selected.has(code));
}
