import type { Express } from "express";
import type { VacationDraft } from "@contoso/shared";
import { beginPortalTask, current, getSessionRequests, identify, results, skip, submit, survey } from "./vacationStore.ts";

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

  const base = "/api/session/:sessionId";
  app.post(base + "/scenarios/:scenarioId/begin", (req, res) => {
    const pageId = req.body?.pageId;
    if (typeof pageId !== "string" || !pageId || pageId.length > 64) { res.sendStatus(400); return; }
    if (beginPortalTask(String(req.params.sessionId), String(req.params.scenarioId), pageId)) res.json({ accepted: true });
    else failure(res, "phase-mismatch");
  });
  app.get(base + "/current", (req, res) => {
    const result = current(String(req.params.sessionId));
    if (result) res.json(result); else failure(res, "unknown-session");
  });
  app.post(base + "/scenarios/:scenarioId/identify", (req, res) => {
    const codes = req.body?.issueCodes;
    if (!Array.isArray(codes) || !codes.every(code => typeof code === "string")) { res.sendStatus(400); return; }
    const result = identify(String(req.params.sessionId), String(req.params.scenarioId), codes);
    if (result) res.json(result); else failure(res, "phase-mismatch");
  });
  app.post(base + "/scenarios/:scenarioId/submit", (req, res) => {
    const { draft, editingId } = req.body ?? {};
    if (!isDraft(draft) || (editingId !== undefined && typeof editingId !== "string")) { res.sendStatus(400); return; }
    const { reviewFailures = 0, attemptId } = req.body;
    if (!Number.isSafeInteger(reviewFailures) || reviewFailures < 0 ||
      (attemptId !== undefined && (typeof attemptId !== "string" || !attemptId || attemptId.length > 64))) { res.sendStatus(400); return; }
    const result = submit(String(req.params.sessionId), String(req.params.scenarioId), draft, editingId, reviewFailures, attemptId);
    if (!result) { failure(res, "phase-mismatch"); return; }
    if (result.issues) { res.status(422).json({ issues: result.issues }); return; }
    if (result.mismatch) { res.status(422).json({ message: "Review the assignment details and try again." }); return; }
    res.json(result);
  });
  app.post(base + "/scenarios/:scenarioId/skip", (req, res) => {
    const reviewFailures = req.body?.reviewFailures ?? 0;
    if (!Number.isSafeInteger(reviewFailures) || reviewFailures < 0) { res.sendStatus(400); return; }
    if (skip(String(req.params.sessionId), String(req.params.scenarioId), reviewFailures)) res.json({ accepted: true });
    else failure(res, "phase-mismatch");
  });
  app.post(base + "/questionnaire", (req, res) => {
    if (survey(String(req.params.sessionId), req.body ?? {})) res.json({ accepted: true });
    else res.sendStatus(400);
  });
  app.get(base + "/results", (req, res) => {
    const result = results(String(req.params.sessionId));
    if (result) res.json(result); else res.sendStatus(409);
  });
}
