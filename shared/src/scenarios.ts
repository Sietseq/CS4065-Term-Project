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
    prompt: "Today is November 2, 2026 (the study reference date). You have 17 days available. You propose a vacation request for November 5-6, 2026, and selected Alex Morgan (yourself) as coverage. Existing requests: VAC-1043 pending December 7-11; VAC-1042 approved November 23-25; VAC-1041 rejected November 16-17. Identify every handbook rule the proposal violates.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["NOTICE", "COVERAGE"],
    initial: { startDate: "2026-11-05", endDate: "2026-11-06", coverageId: "alex", note: "" },
    corrected: { startDate: "2026-11-09", endDate: "2026-11-10", coverageId: "jordan", note: "" },
    expectedSaved: { startDate: "2026-11-09", endDate: "2026-11-10", coverageId: "jordan", status: "pending" },
  },
  {
    id: "practice-edit-v1", version: 1, mode: "edit", phase: "practice",
    title: "Review a change to a pending request",
    prompt: "Today is November 2, 2026 (the study reference date). Your available balance is 15 days, including the five weekdays reserved by VAC-1043; replacing that request releases those five days, leaving 20 days available for the replacement. VAC-1043 is pending for December 7-11, 2026, with Jordan Lee as coverage and a note reading A week away with family. Your first task also created a pending request for November 9-10, 2026. VAC-1042 is approved for November 23-25; VAC-1041 is rejected for November 16-17. You are changing VAC-1043 to November 22-26, keeping Jordan Lee and the note. Identify every handbook rule this edit violates.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["OVERLAP"], requestId: "VAC-1043",
    initial: { startDate: "2026-11-22", endDate: "2026-11-26", coverageId: "jordan", note: "A week away with family." },
    corrected: { startDate: "2026-11-16", endDate: "2026-11-20", coverageId: "jordan", note: "A week away with family." },
    expectedSaved: { startDate: "2026-11-16", endDate: "2026-11-20", coverageId: "jordan", status: "pending" },
  },
  {
    id: "assessment-create-v1", version: 1, mode: "create", phase: "assessment",
    title: "Assess a new vacation request",
    prompt: "Today is November 2, 2026 (the study reference date). You have 17 days available. You propose a vacation request for November 4-6, 2026, and selected Alex Morgan (yourself) as coverage. Existing requests: VAC-1043 pending December 7-11; VAC-1042 approved November 23-25; VAC-1041 rejected November 16-17. Identify every handbook rule the proposal violates.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["NOTICE", "COVERAGE"],
    initial: { startDate: "2026-11-04", endDate: "2026-11-06", coverageId: "alex", note: "" },
    corrected: { startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "sam", note: "" },
    expectedSaved: { startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "sam", status: "pending" },
  },
  {
    id: "assessment-edit-v1", version: 1, mode: "edit", phase: "assessment",
    title: "Assess a change to a pending request",
    prompt: "Today is November 2, 2026 (the study reference date). Your available balance is 15 days, including the five weekdays reserved by VAC-1043; replacing that request releases those five days, leaving 20 days available for the replacement. VAC-1043 is pending for December 7-11, 2026, with Jordan Lee as coverage and a note reading A week away with family. Your first assessment task also created a pending request for November 16-17, 2026, with Sam Rivera as coverage. VAC-1042 is approved for November 23-25; VAC-1041 is rejected for November 16-17. You are changing VAC-1043 to November 22-24, keeping Jordan Lee and the note. Identify every handbook rule this edit violates.",
    issueChoices: SCENARIO_ISSUE_CHOICES, expectedIssueCodes: ["OVERLAP"], requestId: "VAC-1043",
    initial: { startDate: "2026-11-22", endDate: "2026-11-24", coverageId: "jordan", note: "A week away with family." },
    corrected: { startDate: "2026-11-09", endDate: "2026-11-13", coverageId: "jordan", note: "A week away with family." },
    expectedSaved: { startDate: "2026-11-09", endDate: "2026-11-13", coverageId: "jordan", status: "pending" },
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
