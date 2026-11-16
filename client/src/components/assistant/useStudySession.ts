/**
 * Creates the study session and reads the assistant's client-visible settings.
 *
 * The condition is registered with the server once, at mount, and the server is the authority on it
 * afterwards. If either call fails the portal carries on without assistance rather than breaking.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { AssistantClientConfig, StudyCondition, StudyPhase } from "@contoso/shared";
import { createStudySession, fetchAssistantConfig, getStudySession, updateStudyPhase } from "./assistantApi";

/** Used until the server's values arrive, and if the config call fails. */
export const AGENT_HINT_FALLBACK = { inactivityMs: 45_000, cooldownMs: 60_000 };
const ACTIVE_SESSION_KEY = "contoso.studySessionId";

export interface StudySessionState {
  sessionId: string | null;
  participantId: string | null;
  hints: AssistantClientConfig["hints"] | null;
  config: AssistantClientConfig | null;
  error?: string;
}

export interface StudySessionHandle extends StudySessionState {
  /**
   * Registers a replacement session and returns its id, or null if that failed.
   *
   * Sessions are held in memory by the API, so restarting it invalidates the one the browser holds.
   * Only development uses this: silently swapping a session mid-task would split a participant's
   * event stream across two session ids, which is exactly the kind of fabricated continuity the
   * study design forbids.
   */
  recover: () => Promise<string | null>;
}

export function useStudySession(condition: StudyCondition | null, phase: StudyPhase = "practice"): StudySessionHandle {
  const [state, setState] = useState<StudySessionState>({
    sessionId: null,
    participantId: null,
    hints: null,
    config: null,
  });

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        // The session is required; the settings are a nicety, so a failure there is not fatal.
        let session;
        if (condition) {
          session = await createStudySession(condition);
          window.sessionStorage.setItem(ACTIVE_SESSION_KEY, session.sessionId);
        } else {
          const sessionId = window.sessionStorage.getItem(ACTIVE_SESSION_KEY);
          if (!sessionId) throw new Error("Start a practice session before opening assessment.");
          session = await getStudySession(sessionId);
        }
        if (session.phase !== phase) session = await updateStudyPhase(session.sessionId, phase);
        const config = condition === "ai" && phase === "practice"
          ? await fetchAssistantConfig().catch(() => null)
          : null;
        if (cancelled) return;
        setState({
          sessionId: session.sessionId,
          participantId: session.participantId,
          hints: config?.hints ?? (condition === "ai" && phase === "practice" ? AGENT_HINT_FALLBACK : null),
          config,
        });
      } catch (error) {
        if (cancelled) return;
        setState({
          sessionId: null,
          participantId: null,
          hints: null,
          config: null,
          error: error instanceof Error ? error.message : "The study session could not be started.",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [condition, phase]);

  // Concurrent callers share one request rather than creating several sessions.
  const recovering = useRef<Promise<string | null> | null>(null);

  const recover = useCallback(async (): Promise<string | null> => {
    if (recovering.current) return recovering.current;
    const attempt = (async () => {
      try {
        if (!condition || phase !== "practice") return null;
        const session = await createStudySession(condition);
        window.sessionStorage.setItem(ACTIVE_SESSION_KEY, session.sessionId);
        setState(current => ({
          ...current,
          sessionId: session.sessionId,
          participantId: session.participantId,
          error: undefined,
        }));
        return session.sessionId;
      } catch {
        return null;
      } finally {
        recovering.current = null;
      }
    })();
    recovering.current = attempt;
    return attempt;
  }, [condition, phase]);

  return { ...state, recover };
}
