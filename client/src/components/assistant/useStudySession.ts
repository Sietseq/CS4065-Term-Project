/**
 * Creates the study session and reads the assistant's client-visible settings.
 *
 * The condition is registered with the server once, at mount, and the server is the authority on it
 * afterwards. If either call fails the portal carries on without assistance rather than breaking.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { AssistantClientConfig, StudyCondition } from "@contoso/shared";
import { createStudySession, fetchAssistantConfig } from "./assistantApi";

/** Used until the server's values arrive, and if the config call fails. */
export const AGENT_HINT_FALLBACK = { inactivityMs: 45_000, cooldownMs: 60_000 };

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

export function useStudySession(condition: StudyCondition): StudySessionHandle {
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
        const session = await createStudySession(condition);
        const config = await fetchAssistantConfig().catch(() => null);
        if (cancelled) return;
        setState({
          sessionId: session.sessionId,
          participantId: session.participantId,
          hints: config?.hints ?? AGENT_HINT_FALLBACK,
          config,
        });
      } catch (error) {
        if (cancelled) return;
        setState({
          sessionId: null,
          participantId: null,
          hints: null,
          config: null,
          error: error instanceof Error ? error.message : "The assistant could not be started.",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [condition]);

  // Concurrent callers share one request rather than creating several sessions.
  const recovering = useRef<Promise<string | null> | null>(null);

  const recover = useCallback(async (): Promise<string | null> => {
    if (recovering.current) return recovering.current;
    const attempt = (async () => {
      try {
        const session = await createStudySession(condition);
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
  }, [condition]);

  return { ...state, recover };
}
