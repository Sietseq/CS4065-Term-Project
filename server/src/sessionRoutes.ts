/**
 * Session lifecycle for the prototype. The condition is assigned here so that the backend, not the
 * URL, is the authority on what a session is allowed to do.
 */
import type { Express } from "express";
import { createSession, getSession, setPhase, type StudyCondition, type StudyPhase } from "./sessions.ts";

const CONDITIONS: StudyCondition[] = ["documentation", "ai"];
const PHASES: StudyPhase[] = ["practice", "assessment"];

export function registerSessionRoutes(app: Express): void {
  app.post("/api/session", (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const condition = body.condition;
    if (!CONDITIONS.includes(condition as StudyCondition)) {
      response.status(400).json({
        code: "INVALID_REQUEST",
        message: `condition must be one of ${CONDITIONS.join(", ")}.`,
      });
      return;
    }
    const session = createSession({
      condition: condition as StudyCondition,
      participantId: typeof body.participantId === "string" ? body.participantId : undefined,
    });
    response.status(201).json(session);
  });

  app.post("/api/session/:sessionId/phase", (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (!PHASES.includes(body.phase as StudyPhase)) {
      response.status(400).json({ code: "INVALID_REQUEST", message: `phase must be one of ${PHASES.join(", ")}.` });
      return;
    }
    if (getSession(request.params.sessionId)?.phase === "assessment" && body.phase === "practice") {
      response.status(409).json({ message: "Evaluation has already started." }); return;
    }
    const session = setPhase(request.params.sessionId, body.phase as StudyPhase);
    if (!session) {
      response.status(404).json({ code: "UNKNOWN_SESSION", message: "No such session." });
      return;
    }
    response.json(session);
  });

  app.get("/api/session/:sessionId", (request, response) => {
    const session = getSession(request.params.sessionId);
    if (!session) {
      response.status(404).json({ code: "UNKNOWN_SESSION", message: "No such session." });
      return;
    }
    response.json(session);
  });
}
