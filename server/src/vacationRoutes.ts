import type { Express } from "express";
import type { VacationDraft } from "@contoso/shared";
import { getScenarioTaskState, getSessionRequests, submitScenarioIssues, submitScenarioRequest } from "./vacationStore.ts";

function isDraft(value: unknown): value is VacationDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return typeof draft.startDate === "string" && typeof draft.endDate === "string"
    && typeof draft.coverageId === "string" && typeof draft.note === "string";
}

function failure(response: Parameters<Parameters<Express["get"]>[1]>[1], kind: string) {
  const status = kind === "phase-mismatch" || kind === "not-identified" ? 409 : 404;
  response.status(status).json({ code: kind.toUpperCase().replaceAll("-", "_"), message: "This scenario cannot be submitted for the current session." });
}

export function registerVacationRoutes(app: Express): void {
  app.get("/api/session/:sessionId/requests", (request, response) => {
    const requests = getSessionRequests(request.params.sessionId);
    if (!requests) {
      response.status(404).json({ code: "UNKNOWN_SESSION", message: "No such study session." });
      return;
    }
    response.json({ requests });
  });

  app.get("/api/session/:sessionId/scenarios/:scenarioId", (request, response) => {
    const result = getScenarioTaskState(request.params.sessionId, request.params.scenarioId);
    if (result.kind !== "ready") { failure(response, result.kind); return; }
    response.json({ scenario: result.scenario, identified: result.identified, completed: result.completed,
      ...(result.corrected ? { corrected: result.corrected } : {}) });
  });
  app.post("/api/session/:sessionId/scenarios/:scenarioId/identify", (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (!Array.isArray(body.issueCodes) || !body.issueCodes.every(code => typeof code === "string")) {
      response.status(400).json({ code: "INVALID_REQUEST", message: "issueCodes must be an array of strings." });
      return;
    }
    const result = submitScenarioIssues(request.params.sessionId, request.params.scenarioId, body.issueCodes as string[]);
    if (result.kind !== "answered") { failure(response, result.kind); return; }
    response.json({ correct: result.correct, ...(result.correct ? { corrected: result.corrected } : {}) });
  });

  app.post("/api/session/:sessionId/scenarios/:scenarioId/submit", (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (!isDraft(body.draft)) {
      response.status(400).json({ code: "INVALID_REQUEST", message: "A complete vacation draft is required." });
      return;
    }
    const result = submitScenarioRequest(request.params.sessionId, request.params.scenarioId, body.draft);
    if (result.kind === "invalid") { response.status(422).json({ code: "VALIDATION_FAILED", issues: result.issues }); return; }
    if (result.kind === "task-mismatch") {
      response.status(422).json({ code: "TASK_MISMATCH", message: "This request does not match the corrected scenario details. Nothing was saved." });
      return;
    }
    if (result.kind !== "saved") { failure(response, result.kind); return; }
    response.json({ requests: result.requests, saved: result.saved, taskCompleted: result.taskCompleted });
  });
}
