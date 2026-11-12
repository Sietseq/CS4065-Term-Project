/**
 * Minimal server-side session registry.
 *
 * The study condition and phase live here, not in the URL, because the spec requires the backend to
 * decide whether assistance is permitted. A client that navigates to /assisted, or that posts
 * `phase: "practice"`, cannot talk itself into an assistant session: the server only consults this
 * record. Sessions are in-memory and vanish on restart, which matches the rest of the prototype.
 */
import { randomUUID } from "node:crypto";

/** The participant's assigned study condition. Retained during assessment, never acted on there. */
export type StudyCondition = "documentation" | "ai";
export type StudyPhase = "practice" | "assessment";

export interface StudySession {
  sessionId: string;
  /** Opaque participant identifier; never a name. */
  participantId: string;
  condition: StudyCondition;
  phase: StudyPhase;
  createdAt: string;
  /** Set when the scripted development responder has been used, for session metadata. */
  usedDevFallback: boolean;
}

const sessions = new Map<string, StudySession>();

export function createSession(input: { condition: StudyCondition; participantId?: string }): StudySession {
  const session: StudySession = {
    sessionId: randomUUID(),
    participantId: input.participantId?.trim() || `p-${randomUUID().slice(0, 8)}`,
    condition: input.condition,
    phase: "practice",
    createdAt: new Date().toISOString(),
    usedDevFallback: false,
  };
  sessions.set(session.sessionId, session);
  return session;
}

export const getSession = (sessionId: string): StudySession | undefined => sessions.get(sessionId);

export function setPhase(sessionId: string, phase: StudyPhase): StudySession | undefined {
  const session = sessions.get(sessionId);
  if (!session) return undefined;
  session.phase = phase;
  return session;
}

export function markDevFallback(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (session) session.usedDevFallback = true;
}

/**
 * The single authoritative answer to "may this session use the assistant?". Assistance requires
 * both the AI condition and the practice phase.
 */
export function assistanceAllowed(session: StudySession): boolean {
  return session.condition === "ai" && session.phase === "practice";
}

/** Test and reset helper for the prototype; not exposed through the API. */
export const clearSessions = (): void => sessions.clear();
