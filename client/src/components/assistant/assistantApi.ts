/**
 * The only place the client talks to the assistant endpoints.
 *
 * Keeping the transport isolated here means the UI layer never sees server-sent-event framing, and
 * swapping the chat presentation (or the streaming protocol) touches this file alone.
 */
import type {
  AssistantClientConfig,
  AssistantEvent,
  AssistantReply,
  AssistantTrigger,
  AssistantTurn,
  StudyCondition,
  StudyPhase,
  StudySession,
  WorkflowState,
} from "@contoso/shared";

/** A failed assistant call, carrying the server's stable code so the UI can react to it. */
export class AssistantRequestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "AssistantRequestError";
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new AssistantRequestError(
      problem?.code ?? "ASSISTANT_UNAVAILABLE",
      problem?.message ?? `Request failed with status ${response.status}.`,
    );
  }
  return (await response.json()) as T;
}

/**
 * Creates the study session. The condition is sent once, at the start, and the server is the
 * authority on it from then on.
 */
export const createStudySession = (condition: StudyCondition): Promise<StudySession> =>
  postJson<StudySession>("/api/session", { condition });

export const getStudySession = (sessionId: string): Promise<StudySession> =>
  fetch(`/api/session/${encodeURIComponent(sessionId)}`).then(async response => {
    if (!response.ok) throw new AssistantRequestError("UNKNOWN_SESSION", "The study session is unavailable.");
    return (await response.json()) as StudySession;
  });

export const updateStudyPhase = (sessionId: string, phase: StudyPhase): Promise<StudySession> =>
  postJson<StudySession>(`/api/session/${encodeURIComponent(sessionId)}/phase`, { phase });

export async function fetchAssistantConfig(): Promise<AssistantClientConfig> {
  const response = await fetch("/api/assistant/config");
  if (!response.ok) throw new AssistantRequestError("ASSISTANT_UNAVAILABLE", "Could not read assistant settings.");
  return (await response.json()) as AssistantClientConfig;
}

export interface AssistantTurnInput {
  sessionId: string;
  trigger: AssistantTrigger;
  message: string;
  history: AssistantTurn[];
  state?: WorkflowState;
}

/**
 * Runs one assistant turn, calling `onEvent` as each server-sent event arrives.
 *
 * The endpoint is a POST, so this reads the body stream directly rather than using `EventSource`.
 * Resolves with the final reply, or throws `AssistantRequestError`.
 */
export async function streamAssistantTurn(
  input: AssistantTurnInput,
  options: { onEvent: (event: AssistantEvent) => void; signal?: AbortSignal },
): Promise<AssistantReply> {
  const response = await fetch("/api/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(input),
    signal: options.signal,
  });

  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new AssistantRequestError(
      problem?.code ?? "ASSISTANT_UNAVAILABLE",
      problem?.message ?? "The assistant is unavailable.",
    );
  }
  if (!response.body) throw new AssistantRequestError("ASSISTANT_UNAVAILABLE", "The assistant sent no response body.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply: AssistantReply | null = null;
  let failure: AssistantRequestError | null = null;

  /** One `event:`/`data:` pair. `done` carries the reply itself as its data payload. */
  const handleFrame = (frame: string): void => {
    let name = "";
    const dataLines: string[] = [];
    for (const line of frame.split("\n")) {
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!name || dataLines.length === 0) return;

    let data: unknown;
    try {
      data = JSON.parse(dataLines.join("\n"));
    } catch {
      return; // A frame we cannot parse is dropped rather than crashing the panel.
    }

    if (name === "done") {
      reply = data as AssistantReply;
      options.onEvent({ type: "done", reply });
      return;
    }
    if (name === "error") {
      const problem = data as { code?: string; message?: string };
      failure = new AssistantRequestError(
        problem.code ?? "ASSISTANT_UNAVAILABLE",
        problem.message ?? "The assistant failed.",
      );
      return;
    }
    options.onEvent(data as AssistantEvent);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    // Frames are separated by a blank line; keep any partial frame in the buffer.
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) if (frame.trim()) handleFrame(frame);
  }
  if (buffer.trim()) handleFrame(buffer);

  if (failure) throw failure;
  if (!reply) throw new AssistantRequestError("ASSISTANT_UNAVAILABLE", "The assistant stopped before answering.");
  return reply;
}
