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
  brief: string;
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

function scenario(id: string, title: string, situation: string, brief: string,
  expectedIssueCodes: VacationScenario["expectedIssueCodes"], proposed: string[], target: string[], edit = false): VacationScenario {
  const draft = ([startDate, endDate, coverageId]: string[]): VacationDraft => ({
    startDate, endDate, coverageId, note: edit ? "A week away with family." : "",
  });
  const corrected = draft(target);
  return { id, version: 1, title, brief, prompt: situation, issueChoices: SCENARIO_ISSUE_CHOICES,
    phase: id.startsWith("practice") ? "practice" : "assessment", mode: edit ? "edit" : "create",
    requestId: edit ? "VAC-1043" : undefined, expectedIssueCodes, initial: draft(proposed),
    corrected, expectedSaved: { startDate: corrected.startDate, endDate: corrected.endDate,
      coverageId: corrected.coverageId, status: "pending" } };
}

export const VACATION_SCENARIOS: readonly VacationScenario[] = [
  scenario("practice-create-v1", "Family visit", "Today is November 2. You plan to travel November 5–6 and listed yourself as coverage.",
    "Book November 9–10 with Jordan Lee covering.", ["NOTICE","COVERAGE"],
    ["2026-11-05","2026-11-06","alex"], ["2026-11-09","2026-11-10","jordan"]),
  scenario("practice-edit-v1", "Reschedule a family trip",
    "You want to change your December 7–11 vacation request (VAC-1043). You have 17 days of leave available. Changing this request frees up the 5 days it currently holds, giving you 22 days to use for the replacement.\n\n" +
    "You’d like to take November 9 through December 11, with Jordan covering. That would use 25 weekdays. You also have approved vacation on November 23–25.",
    "Move VAC-1043 to November 16–20 with Jordan Lee covering.", ["OVERLAP","BALANCE"],
    ["2026-11-09","2026-12-11","jordan"], ["2026-11-16","2026-11-20","jordan"], true),
  scenario("practice-order-v1", "Moving house", "Sam can cover your move. The draft starts November 19 and ends November 18.",
    "Book both moving days, November 18 and 19, with Sam Rivera covering.", ["ORDER"],
    ["2026-11-19","2026-11-18","sam"], ["2026-11-18","2026-11-19","sam"]),
  scenario("practice-weekdays-v1", "Weekend workshop", "Taylor can cover a workshop trip. The proposed leave runs Saturday November 28 through Sunday November 29.",
    "Request the travel day, Monday November 30, with Taylor Chen covering.", ["WEEKDAYS"],
    ["2026-11-28","2026-11-29","taylor"], ["2026-11-30","2026-11-30","taylor"]),
  scenario("assessment-order-v1", "Apartment handover", "Your handover draft lists December 4 as the first day and December 3 as the last. Taylor is available.",
    "The handover takes both December 3 and 4. Taylor Chen will cover.", ["ORDER"],
    ["2026-12-04","2026-12-03","taylor"], ["2026-12-03","2026-12-04","taylor"]),
  scenario("assessment-create-v1", "A change in childcare", "It is November 2. You drafted leave for November 4–6 with the coverage field empty.",
    "Your family has arranged care until November 16. Request November 16 and 17 with Sam Rivera covering.", ["NOTICE","COVERAGE"],
    ["2026-11-04","2026-11-06",""], ["2026-11-16","2026-11-17","sam"]),
  scenario("assessment-weekdays-v1", "Return from a reunion", "Jordan agreed to cover. Your draft for the reunion includes only Saturday December 12 and Sunday December 13.",
    "Your return flight uses one workday, December 14. Jordan Lee is covering.", ["WEEKDAYS"],
    ["2026-12-12","2026-12-13","jordan"], ["2026-12-14","2026-12-14","jordan"]),
  scenario("assessment-edit-v1", "Change travel arrangements",
    "Your travel dates have changed. You’d like Taylor to cover November 16 through December 18, a total of 25 weekdays. You already have approved vacation on November 23–25.\n\n" +
    "You plan to change your December 7–11 request (VAC-1043). You have 17 days available now. Changing that request gives you back its 5 days, so you have 22 days available for the new dates.",
    "Your revised booking for VAC-1043 is November 30 through December 4. Taylor Chen will cover.", ["OVERLAP","BALANCE"],
    ["2026-11-16","2026-12-18","taylor"], ["2026-11-30","2026-12-04","taylor"], true),
];

export function getVacationScenario(id: string): VacationScenario | undefined {
  return VACATION_SCENARIOS.find(scenario => scenario.id === id);
}

export function scenarioIssuesAreCorrect(scenario: VacationScenario, selectedCodes: readonly string[]): boolean {
  const selected = new Set(selectedCodes);
  const expected = new Set(scenario.expectedIssueCodes);
  return selected.size === selectedCodes.length && selected.size === expected.size && [...expected].every(code => selected.has(code));
}
