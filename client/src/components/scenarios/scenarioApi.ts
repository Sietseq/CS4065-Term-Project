import type { VacationDraft, VacationRequest, ValidationIssue, VacationScenario } from "@contoso/shared";

type PublicScenario = Pick<VacationScenario, "id" | "version" | "mode" | "phase" | "title" | "prompt" | "issueChoices" | "requestId">;
export interface ScenarioTaskState { scenario: PublicScenario; identified: boolean; completed: boolean; corrected?: VacationDraft }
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
export function fetchScenarioState(sessionId: string, scenarioId: string): Promise<ScenarioTaskState> {
  return requestJson(`${sessionPath(sessionId)}/scenarios/${encodeURIComponent(scenarioId)}`);
}
export async function fetchSessionRequests(sessionId: string): Promise<VacationRequest[]> {
  return (await requestJson<{ requests: VacationRequest[] }>(`${sessionPath(sessionId)}/requests`)).requests;
}
export function submitScenarioAnswer(sessionId: string, scenarioId: string, issueCodes: readonly string[]) {
  return post<{ correct: boolean; corrected?: VacationDraft }>(`${sessionPath(sessionId)}/scenarios/${encodeURIComponent(scenarioId)}/identify`, { issueCodes });
}
export function submitScenarioForm(sessionId: string, scenarioId: string, draft: VacationDraft): Promise<SavedScenarioRequest> {
  return post(`${sessionPath(sessionId)}/scenarios/${encodeURIComponent(scenarioId)}/submit`, { draft });
}