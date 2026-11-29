import type { VacationDraft, VacationRequest, ValidationIssue, VacationScenario } from "@contoso/shared";

type PublicScenario = Pick<VacationScenario, "id" | "title" | "prompt" | "issueChoices" | "mode"> & { brief?: string };
export interface ScenarioTaskState { index: number; total: number; requests: VacationRequest[]; answered: boolean; surveyed: boolean; scenario?: PublicScenario }
export interface SavedScenarioRequest { requests: VacationRequest[]; saved: VacationRequest; taskCompleted: boolean }

export class ScenarioApiError extends Error {
  constructor(message: string, readonly issues: ValidationIssue[] = []) { super(message); }
}
async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ScenarioApiError(
    typeof body.message === "string" ? body.message : "The study server could not complete the request.",
    Array.isArray(body.issues) ? body.issues as ValidationIssue[] : [],
  );
  return body as T;
}
function post<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
const sessionPath = (sessionId: string) => `/api/session/${encodeURIComponent(sessionId)}`;
export function fetchScenarioState(sessionId: string): Promise<ScenarioTaskState> {
  return requestJson(`${sessionPath(sessionId)}/current`);
}
export async function fetchSessionRequests(sessionId: string): Promise<VacationRequest[]> {
  return (await requestJson<{ requests: VacationRequest[] }>(`${sessionPath(sessionId)}/requests`)).requests;
}
export function submitScenarioAnswer(sessionId: string, scenarioId: string, issueCodes: readonly string[]) {
  return post<{ accepted: boolean }>(`${sessionPath(sessionId)}/scenarios/${encodeURIComponent(scenarioId)}/identify`, { issueCodes });
}
const pageId = crypto.randomUUID();
export function beginEvaluationTask(id: string, task: string) {
  return post(sessionPath(id) + "/scenarios/" + encodeURIComponent(task) + "/begin", { pageId });
}
function failuresKey(id: string, task: string) { return "contoso.reviewFailures." + id + "." + task; }
function reviewFailures(id: string, task: string) { return Number(sessionStorage.getItem(failuresKey(id, task)) ?? 0); }
export function countFailedReview(id: string, task: string) {
  sessionStorage.setItem(failuresKey(id, task), String(reviewFailures(id, task) + 1));
}
export function submitScenarioForm(sessionId: string, scenarioId: string, draft: VacationDraft, editingId?: string, evaluation = false): Promise<SavedScenarioRequest> {
  const measurements = evaluation ? { reviewFailures: reviewFailures(sessionId, scenarioId), attemptId: crypto.randomUUID() } : {};
  return post(`${sessionPath(sessionId)}/scenarios/${encodeURIComponent(scenarioId)}/submit`, { draft, editingId, ...measurements });
}
export function skipScenario(id: string, task: string) {
  return post(sessionPath(id) + "/scenarios/" + encodeURIComponent(task) + "/skip", { reviewFailures: reviewFailures(id, task) });
}
export interface Ratings { ease: number; helpfulness: number; satisfaction: number; comment: string }
export function sendRatings(id: string, ratings: Ratings) { return post(sessionPath(id) + "/questionnaire", ratings); }
export interface Results {
  participantId: string; condition: string; tasksCorrect: number; totalTasks: number; taskAccuracy: number;
  policiesCorrect: number; totalQuestions: number; policyAccuracy: number;
  scenarios: { id: string; task: string; policyCorrect: boolean; elapsedSeconds: number | null; timingInterrupted: boolean;
    validationFailures: number; incorrectSaves: number; totalMistakes: number }[]; questionnaire: Ratings;
}
export function fetchResults(id: string) { return requestJson<Results>(sessionPath(id) + "/results"); }
