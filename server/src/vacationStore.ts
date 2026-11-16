import { randomUUID } from "node:crypto";
import {
  createSeedRequests, getVacationScenario, scenarioIssuesAreCorrect, saveVacation,
  validateVacation, type VacationDraft, type VacationRequest, type ValidationIssue,
} from "@contoso/shared";
import { getSession } from "./sessions.ts";

interface SessionVacationData {
  phase: string;
  requests: VacationRequest[];
  identifiedScenarios: Set<string>;
  completedScenarios: Set<string>;
}

const dataBySession = new Map<string, SessionVacationData>();

function sessionData(sessionId: string): SessionVacationData | undefined {
  const session = getSession(sessionId);
  if (!session) return undefined;
  let data = dataBySession.get(sessionId);
  if (!data || data.phase !== session.phase) {
    data = { phase: session.phase, requests: createSeedRequests(), identifiedScenarios: new Set(), completedScenarios: new Set() };
    dataBySession.set(sessionId, data);
  }
  return data;
}

export function getSessionRequests(sessionId: string): VacationRequest[] | undefined {
  return sessionData(sessionId)?.requests.map(request => ({ ...request }));
}

export function getScenarioTaskState(sessionId: string, scenarioId: string) {
  const data = sessionData(sessionId);
  if (!data) return { kind: "unknown-session" as const };
  const scenario = getVacationScenario(scenarioId);
  if (!scenario) return { kind: "unknown-scenario" as const };
  if (scenario.phase !== data.phase) return { kind: "phase-mismatch" as const };
  const { expectedIssueCodes: _answers, corrected, initial: _initial, ...publicScenario } = scenario;
  const identified = data.identifiedScenarios.has(scenario.id);
  return { kind: "ready" as const, scenario: publicScenario, identified,
    completed: data.completedScenarios.has(scenario.id), ...(identified ? { corrected } : {}) };
}
export function submitScenarioIssues(sessionId: string, scenarioId: string, selectedCodes: readonly string[]) {
  const data = sessionData(sessionId);
  if (!data) return { kind: "unknown-session" as const };
  const scenario = getVacationScenario(scenarioId);
  if (!scenario) return { kind: "unknown-scenario" as const };
  if (scenario.phase !== data.phase) return { kind: "phase-mismatch" as const };
  const correct = scenarioIssuesAreCorrect(scenario, selectedCodes);
  if (correct) data.identifiedScenarios.add(scenario.id);
  return { kind: "answered" as const, correct, ...(correct ? { corrected: scenario.corrected } : {}) };
}

export function submitScenarioRequest(sessionId: string, scenarioId: string, draft: VacationDraft) {
  const data = sessionData(sessionId);
  if (!data) return { kind: "unknown-session" as const };
  const scenario = getVacationScenario(scenarioId);
  if (!scenario) return { kind: "unknown-scenario" as const };
  if (scenario.phase !== data.phase) return { kind: "phase-mismatch" as const };
  if (!data.identifiedScenarios.has(scenario.id)) return { kind: "not-identified" as const };
  const editingId = scenario.mode === "edit" ? scenario.requestId : undefined;
  const issues = validateVacation(draft, data.requests, editingId);
  if (issues.length) return { kind: "invalid" as const, issues };
  const target = scenario.corrected;
  if (draft.startDate !== target.startDate || draft.endDate !== target.endDate
    || draft.coverageId !== target.coverageId || draft.note !== target.note)
    return { kind: "task-mismatch" as const };
  const id = editingId ?? `VAC-${randomUUID().slice(0, 8).toUpperCase()}`;
  const result = saveVacation(data.requests, draft, id, editingId);
  if (result.issues.length) return { kind: "invalid" as const, issues: result.issues };
  data.requests = result.requests;
  const saved = data.requests.find(request => request.id === id)!;
  const expected = scenario.expectedSaved;
  const taskCompleted = saved.startDate === expected.startDate && saved.endDate === expected.endDate
    && saved.coverageId === expected.coverageId && saved.status === expected.status
    && (scenario.mode === "create" || saved.id === scenario.requestId);
  if (taskCompleted) data.completedScenarios.add(scenario.id);
  return { kind: "saved" as const, requests: getSessionRequests(sessionId)!, saved: { ...saved }, taskCompleted };
}
