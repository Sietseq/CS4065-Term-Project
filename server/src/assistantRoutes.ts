/**
 * Assistant HTTP surface.
 *
 *   GET  /api/assistant/config          hint thresholds and availability, no credentials
 *   POST /api/assistant/chat            one assistant turn, streamed as server-sent events
 *
 * The assistant is created lazily on the first chat request, because loading the embedding model
 * costs a few seconds and the portal must stay usable for the two non-AI conditions without it.
 * Every failure path leaves the portal working and reports a stable code to the client.
 */
import type { Express, Request, Response } from "express";
import {
  AssessmentAssistanceError,
  createAssistant,
  loadAgentConfig,
  type Assistant,
  type AssistantRequest,
  type AssistantTrigger,
  type AssistantTurn,
  type WorkflowState,
} from "@contoso/agent";
import { assistanceAllowed, getSession, markDevFallback } from "./sessions.ts";
import { current } from "./vacationStore.ts";

function words(text: string): string {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";
}

export function containsScenarioQuestion(message: string, prompt: string): boolean {
  return (" " + words(message) + " ").includes(" " + words(prompt) + " ");
}

const TRIGGERS: AssistantTrigger[] = ["question", "error_hint", "inactivity_hint", "expand"];

let assistantPromise: Promise<Assistant> | null = null;

/** One shared assistant instance; the index and embedding model are loaded once per process. */
function getAssistant(): Promise<Assistant> {
  if (!assistantPromise) {
    assistantPromise = createAssistant().catch(error => {
      // Allow a later request to retry rather than poisoning the process.
      assistantPromise = null;
      throw error;
    });
  }
  return assistantPromise;
}

/** Validates the request body without trusting anything in it. */
function parseBody(body: unknown): { request: Omit<AssistantRequest, "phase">; error?: undefined } | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "A JSON body is required." };
  const raw = body as Record<string, unknown>;
  const sessionId = typeof raw.sessionId === "string" ? raw.sessionId : "";
  if (!sessionId) return { error: "sessionId is required." };
  const trigger = TRIGGERS.includes(raw.trigger as AssistantTrigger) ? (raw.trigger as AssistantTrigger) : "question";
  const message = typeof raw.message === "string" ? raw.message : "";
  if (!message && trigger === "question") return { error: "message is required for a question." };
  const history: AssistantTurn[] = Array.isArray(raw.history)
    ? raw.history.flatMap(entry => {
        if (typeof entry !== "object" || entry === null) return [];
        const turn = entry as Record<string, unknown>;
        if ((turn.role !== "user" && turn.role !== "assistant") || typeof turn.content !== "string") return [];
        return [{ role: turn.role, content: turn.content } satisfies AssistantTurn];
      })
    : [];
  return {
    request: {
      sessionId,
      trigger,
      message,
      history,
      state: (raw.state as WorkflowState | undefined) ?? undefined,
    },
  };
}

const sse = (response: Response, event: string, data: unknown): void => {
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
};

export function registerAssistantRoutes(app: Express): void {
  app.get("/api/assistant/config", (_request, response) => {
    const config = loadAgentConfig();
    // Deliberately excludes the model name's credentials and any key material.
    response.json({
      hints: config.hints,
      mode: config.mode,
      model: config.model,
      devFallback: config.devFallback,
    });
  });

  app.post("/api/assistant/chat", async (request: Request, response: Response) => {
    const parsed = parseBody(request.body);
    if ("error" in parsed) {
      response.status(400).json({ code: "INVALID_REQUEST", message: parsed.error });
      return;
    }

    // The session record, not the client, decides whether assistance is permitted.
    const session = getSession(parsed.request.sessionId);
    if (!session) {
      response.status(404).json({ code: "UNKNOWN_SESSION", message: "No such session." });
      return;
    }
    if (!assistanceAllowed(session)) {
      response.status(403).json({
        code: "ASSISTANCE_NOT_PERMITTED",
        message: "Assistance is not available for this session.",
      });
      return;
    }

    const prompt = current(session.sessionId)?.scenario?.prompt;
    if (prompt) {
      if (containsScenarioQuestion(parsed.request.message, prompt)) {
        response.type("text/event-stream").set("Cache-Control", "no-store");
        sse(response, "done", {
          text: "Try the question yourself first. If a handbook rule is unclear, you can ask me about it.",
          citations: [], toolsUsed: [], fallback: false, model: "scenario-copy-check",
          mode: loadAgentConfig().mode, latencyMs: 0,
        });
        response.end();
        return;
      }
      parsed.request.history = parsed.request.history.filter(turn =>
        turn.role !== "user" || !containsScenarioQuestion(turn.content, prompt));
    }

    let assistant: Assistant;
    try {
      assistant = await getAssistant();
    } catch (error) {
      response.status(503).json({
        code: "ASSISTANT_UNAVAILABLE",
        message: error instanceof Error ? error.message : "The assistant could not be started.",
      });
      return;
    }

    response.status(200).set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Stops intermediaries buffering the stream and defeating token-by-token delivery.
      "X-Accel-Buffering": "no",
    });
    response.flushHeaders();

    // Abandon the model call if the participant navigates away or closes the panel.
    const controller = new AbortController();
    request.on("close", () => controller.abort());

    const turn: AssistantRequest = { ...parsed.request, phase: session.phase };
    try {
      for await (const event of assistant.stream(turn, { signal: controller.signal })) {
        if (response.writableEnded) break;
        if (event.type === "done" && event.reply.fallback) markDevFallback(session.sessionId);
        sse(response, event.type, event.type === "done" ? event.reply : event);
      }
    } catch (error) {
      if (!response.writableEnded) {
        const aborted = controller.signal.aborted;
        sse(response, "error", {
          code:
            error instanceof AssessmentAssistanceError
              ? error.code
              : aborted
                ? "ASSISTANT_ABORTED"
                : "ASSISTANT_UNAVAILABLE",
          message: error instanceof Error ? error.message : "The assistant failed.",
        });
      }
    } finally {
      if (!response.writableEnded) response.end();
    }
  });
}
