import { randomUUID } from "node:crypto";
import { createSeedRequests, saveVacation, type VacationDraft } from "@contoso/shared";
import { VACATION_SCENARIOS, scenarioIssuesAreCorrect } from "@contoso/shared/scenarios";
import { getSession } from "./sessions.ts";

interface Outcome {
  id: string; policyCorrect: boolean; task: "correct" | "incorrect" | "skipped";
  elapsedSeconds: number | null; timingInterrupted: boolean;
  validationFailures: number; incorrectSaves: number; totalMistakes: number;
}
interface Questionnaire { ease: number; helpfulness: number; satisfaction: number; comment: string }
interface Run {
  phase: string; index: number; answered: boolean; firstCorrect?: boolean;
  requests: ReturnType<typeof createSeedRequests>; outcomes: Outcome[];
  questionnaire?: Questionnaire;
  measurement?: { start: number; pageId: string; interrupted: boolean; failures: Set<string> };
}
const runs = new Map<string, Run>();
function state(id: string) {
  const session = getSession(id);
  if (!session) return;
  let run = runs.get(id);
  if (!run || run.phase !== session.phase) {
    run = { phase: session.phase, index: 0, answered: false, requests: createSeedRequests(), outcomes: [] };
    runs.set(id, run);
  }
  const bank = VACATION_SCENARIOS.filter(item => item.phase === session.phase);
  return { run, scenario: bank[run.index], total: bank.length, session };
}
export function getSessionRequests(id: string) { return state(id)?.run.requests; }
export function current(id: string) {
  const data = state(id);
  if (!data) return;
  const { run, scenario, total } = data;
  return { index: run.index, total, requests: run.requests, answered: run.answered,
    surveyed: !!run.questionnaire, scenario: scenario && {
      id: scenario.id, title: scenario.title, prompt: scenario.prompt, issueChoices: scenario.issueChoices,
      brief: run.answered ? scenario.brief : undefined, mode: scenario.mode
    } };
}
function advance(run: Run) {
  delete run.measurement;
  run.index++; run.answered = false; delete run.firstCorrect; run.requests = createSeedRequests();
}
export function beginPortalTask(id: string, task: string, pageId: string) {
  const data = state(id);
  if (!data || data.scenario?.id !== task || data.run.phase !== "assessment" || !data.run.answered) return false;
  const measurement = data.run.measurement ??= {
    start: performance.now(), pageId, interrupted: false, failures: new Set<string>(),
  };
  if (measurement.pageId !== pageId) measurement.interrupted = true;
  return true;
}

function recordOutcome(run: Run, id: string, task: Outcome["task"], reviewFailures: number) {
  const measurement = run.measurement;
  const timingInterrupted = !measurement || measurement.interrupted;
  const elapsedSeconds = measurement && !timingInterrupted ? Math.round(performance.now() - measurement.start) / 1000 : null;
  const validationFailures = (measurement?.failures.size ?? 0) + reviewFailures;
  const incorrectSaves = Number(task === "incorrect");
  run.outcomes.push({ id, task, policyCorrect: run.firstCorrect!, elapsedSeconds, timingInterrupted,
    validationFailures, incorrectSaves, totalMistakes: validationFailures + incorrectSaves });
}
export function identify(id: string, task: string, codes: string[]) {
  const data = state(id);
  if (!data?.scenario || data.scenario.id !== task) return;
  const { run, scenario } = data;
  const correct = scenarioIssuesAreCorrect(scenario, codes);
  if (run.phase === "assessment") {
    run.firstCorrect ??= correct;
    run.answered = true;
    return { accepted: true };
  }
  run.answered ||= correct;
  return { accepted: run.answered };
}
export function submit(id: string, task: string, draft: VacationDraft, editingId?: string, reviewFailures = 0, attemptId: string = randomUUID()) {
  const data = state(id);
  if (!data?.scenario || data.scenario.id !== task || !data.run.answered) return;
  const { scenario, run } = data;
  if (run.phase === "assessment" && !run.measurement) return;
  const savedId = editingId ?? "VAC-" + randomUUID();
  const result = saveVacation(run.requests, draft, savedId, editingId);
  if (result.issues.length) {
    run.measurement?.failures.add(attemptId);
    return { issues: result.issues };
  }
  const saved = result.requests.find(row => row.id === savedId)!;
  const target = scenario.expectedSaved;
  const correct = editingId === scenario.requestId && saved.startDate === target.startDate &&
    saved.endDate === target.endDate && saved.coverageId === target.coverageId && saved.status === target.status;
  if (run.phase === "practice" && !correct) return { mismatch: true };
  run.requests = result.requests;
  if (run.phase === "assessment") recordOutcome(run, task, correct ? "correct" : "incorrect", reviewFailures);
  advance(run);
  return { saved, requests: result.requests, taskCompleted: true };
}
export function skip(id: string, task: string, reviewFailures = 0) {
  const data = state(id);
  if (!data?.scenario || data.scenario.id !== task || data.run.phase !== "assessment" || !data.run.measurement) return false;
  recordOutcome(data.run, task, "skipped", reviewFailures);
  advance(data.run);
  return true;
}
export function survey(id: string, value: Questionnaire) {
  const data = state(id);
  if (!data || data.run.phase !== "assessment" || data.scenario) return false;
  if (![value.ease, value.helpfulness, value.satisfaction].every(n => Number.isInteger(n) && n >= 1 && n <= 7)
    || typeof value.comment !== "string" || value.comment.length > 2000) return false;
  data.run.questionnaire ??= { ease: value.ease, helpfulness: value.helpfulness, satisfaction: value.satisfaction, comment: value.comment };
  return true;
}
export function results(id: string) {
  const data = state(id);
  if (!data?.run.questionnaire || data.run.phase !== "assessment") return;
  const { run, total, session } = data;
  const tasksCorrect = run.outcomes.filter(x => x.task === "correct").length;
  const policiesCorrect = run.outcomes.filter(x => x.policyCorrect).length;
  return { participantId: session.participantId, condition: session.condition, tasksCorrect, totalTasks: total,
    taskAccuracy: 100*tasksCorrect/total, policiesCorrect, totalQuestions: total, policyAccuracy: 100*policiesCorrect/total,
    scenarios: run.outcomes, questionnaire: run.questionnaire };
}
