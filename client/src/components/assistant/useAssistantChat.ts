/**
 * Owns the conversation. assistant-ui renders this state through its external-store runtime; the
 * messages array, identity, retry, and streaming all stay under our control so that the study's
 * logging and hint behaviour are not at the mercy of a library's internal model.
 *
 * The authoritative list lives in a ref and is mirrored into state through `applyMessages`, so
 * nothing reads a stale array and no state updater has side effects. React runs updaters twice
 * under StrictMode, so an impure one would be a real hazard here.
 */
import { useCallback, useRef, useState } from "react";
import type { AssistantTrigger, AssistantTurn, Citation, WorkflowState } from "@contoso/shared";
import { AssistantRequestError, streamAssistantTurn } from "./assistantApi";
import { emitStudyEvent } from "./studyEvents";

export type PanelMessageStatus = "streaming" | "complete" | "failed";

export interface PanelMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  status: PanelMessageStatus;
  /** Why this assistant turn exists. Absent on participant messages. */
  trigger?: AssistantTrigger;
  citations?: Citation[];
  /** True when the scripted development responder produced the reply. */
  fallback?: boolean;
  /** Name of the tool the agent is currently running, for a progress line while it works. */
  activeTool?: string;
  /** Set on a failed turn so it can be retried without duplicating anything. */
  error?: { code: string; message: string };
  /** The participant message this reply answers, used to retry the right turn. */
  replyTo?: string;
}

export interface UseAssistantChatOptions {
  sessionId: string | null;
  /** Reads the current workflow state at send time, so the agent sees where the user actually is. */
  getState: () => WorkflowState;
  /** How many turns of history to replay. */
  historyTurns?: number;
  /**
   * Supplied only in development. When the API has forgotten the session — it keeps sessions in
   * memory, so any restart loses them — this registers a new one and the turn is retried once.
   * Left undefined for a study run, where a session must never change under a participant.
   */
  onSessionLost?: () => Promise<string | null>;
}

const newId = (): string =>
  // randomUUID needs a secure context; a LAN address in a browser is not one.
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useAssistantChat({
  sessionId,
  getState,
  historyTurns = 8,
  onSessionLost,
}: UseAssistantChatOptions) {
  const [messages, setMessages] = useState<PanelMessage[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const messagesRef = useRef<PanelMessage[]>([]);
  const runningRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  /** The single way the message list changes: ref first, then state, with a pure updater. */
  const applyMessages = useCallback((update: (current: PanelMessage[]) => PanelMessage[]) => {
    const next = update(messagesRef.current);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const updateMessage = useCallback(
    (id: string, patch: Partial<PanelMessage>) => {
      applyMessages(current => current.map(message => (message.id === id ? { ...message, ...patch } : message)));
    },
    [applyMessages],
  );

  /** The bounded history sent to the server: completed turns only, oldest first. */
  const historyFrom = useCallback(
    (list: PanelMessage[]): AssistantTurn[] =>
      list
        .filter(message => message.status === "complete" && message.text.trim() !== "")
        .slice(-historyTurns)
        .map(message => ({ role: message.role, content: message.text })),
    [historyTurns],
  );

  const runTurn = useCallback(
    async (options: {
      trigger: AssistantTrigger;
      text?: string;
      userMessageId?: string;
      assistantId?: string;
      validationCodes?: string[];
      /** Used by session recovery, since the prop has not updated yet at that point. */
      sessionIdOverride?: string;
      /** Guards against recovering more than once for one turn. */
      recovered?: boolean;
    }): Promise<void> => {
      const activeSession = options.sessionIdOverride ?? sessionId;
      if (!activeSession || runningRef.current) return;

      const isRetry = Boolean(options.assistantId);
      const text = options.text ?? "";
      const assistantId = options.assistantId ?? newId();
      // A participant question adds its own message; hints and retries do not.
      const userMessageId =
        options.userMessageId ?? (options.trigger === "question" && !isRetry ? newId() : undefined);

      // History is read before the new messages are added, from the authoritative list.
      const historySnapshot = historyFrom(messagesRef.current.filter(message => message.id !== assistantId));

      applyMessages(current => {
        const next = [...current];
        if (userMessageId && !next.some(message => message.id === userMessageId)) {
          next.push({ id: userMessageId, role: "user", text, status: "complete" });
        }
        const placeholder: PanelMessage = {
          id: assistantId,
          role: "assistant",
          text: "",
          status: "streaming",
          trigger: options.trigger,
          replyTo: userMessageId,
        };
        const existing = next.findIndex(message => message.id === assistantId);
        if (existing >= 0) next[existing] = placeholder;
        else next.push(placeholder);
        return next;
      });

      runningRef.current = true;
      setIsRunning(true);
      const controller = new AbortController();
      abortRef.current = controller;

      if (options.trigger === "question" || options.trigger === "expand") {
        emitStudyEvent("assistant_message_sent", {
          sessionId: activeSession,
          messageId: assistantId,
          trigger: options.trigger,
          messageLength: text.length,
          retry: isRetry,
        });
      } else {
        emitStudyEvent("hint_shown", {
          sessionId: activeSession,
          messageId: assistantId,
          trigger: options.trigger,
          validationCodes: options.validationCodes,
        });
      }

      let streamed = "";
      // Set in the catch below; acted on after `finally` has cleared the in-flight guard.
      let recoverTo: string | null = null;
      try {
        const reply = await streamAssistantTurn(
          {
            sessionId: activeSession,
            trigger: options.trigger,
            message: text,
            history: historySnapshot,
            state: getState(),
          },
          {
            signal: controller.signal,
            onEvent: event => {
              if (event.type === "token") {
                streamed += event.text;
                // Text arriving means the tool phase is over.
                updateMessage(assistantId, { text: streamed, activeTool: undefined });
              } else if (event.type === "tool") {
                updateMessage(assistantId, { activeTool: event.name });
              }
            },
          },
        );
        updateMessage(assistantId, {
          // The final reply is authoritative; streamed text is only a preview of it.
          text: reply.text || streamed,
          status: "complete",
          citations: reply.citations,
          fallback: reply.fallback,
          activeTool: undefined,
          error: undefined,
        });
        emitStudyEvent("assistant_response_received", {
          sessionId: activeSession,
          messageId: assistantId,
          trigger: options.trigger,
          latencyMs: reply.latencyMs,
          citationCount: reply.citations.length,
          toolsUsed: reply.toolsUsed,
          fallback: reply.fallback,
        });
      } catch (error) {
        const aborted = controller.signal.aborted;
        const code =
          error instanceof AssistantRequestError
            ? error.code
            : aborted
              ? "ASSISTANT_ABORTED"
              : "ASSISTANT_UNAVAILABLE";
        const message =
          code === "UNKNOWN_SESSION"
            ? "The study session was lost, most likely because the API restarted. Reload the page to start a new one."
            : error instanceof Error && error.message
              ? error.message
              : "The assistant could not be reached. The portal still works.";
        updateMessage(assistantId, {
          status: "failed",
          error: { code, message },
          text: streamed,
          activeTool: undefined,
        });
        emitStudyEvent("assistant_request_failed", {
          sessionId: activeSession,
          messageId: assistantId,
          trigger: options.trigger,
          code,
        });
        // The API forgot this session, usually because it restarted. In development, register a new
        // one and run the turn again so the panel keeps working; the client owns the history, so the
        // conversation continues intact.
        if (code === "UNKNOWN_SESSION" && !options.recovered && onSessionLost) {
          recoverTo = await onSessionLost();
        }
      } finally {
        runningRef.current = false;
        setIsRunning(false);
        abortRef.current = null;
      }

      if (recoverTo) {
        await runTurn({
          ...options,
          assistantId,
          userMessageId,
          sessionIdOverride: recoverTo,
          recovered: true,
        });
      }
    },
    [applyMessages, getState, historyFrom, onSessionLost, sessionId, updateMessage],
  );

  const ask = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      void runTurn({ trigger: "question", text: trimmed });
    },
    [runTurn],
  );

  /** Asks for the fuller explanation of the previous answer. */
  const expand = useCallback(
    (messageId: string) => {
      emitStudyEvent("hint_expanded", { sessionId: sessionId ?? undefined, messageId });
      void runTurn({ trigger: "expand", text: "Please explain that in more detail." });
    },
    [runTurn, sessionId],
  );

  /** Re-runs a failed turn in place. The message keeps its id, so nothing is duplicated. */
  const retry = useCallback(
    (messageId: string) => {
      const failed = messagesRef.current.find(message => message.id === messageId);
      if (!failed || failed.status !== "failed") return;
      const question = failed.replyTo
        ? messagesRef.current.find(message => message.id === failed.replyTo)
        : undefined;
      void runTurn({
        trigger: failed.trigger ?? "question",
        text: question?.text ?? "",
        userMessageId: failed.replyTo,
        assistantId: failed.id,
      });
    },
    [runTurn],
  );

  /** Fires an automatic hint. Called by `useHintTriggers`, never by the composer. */
  const sendHint = useCallback(
    (trigger: Extract<AssistantTrigger, "error_hint" | "inactivity_hint">, validationCodes?: string[]) => {
      void runTurn({ trigger, validationCodes });
    },
    [runTurn],
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  return { messages, isRunning, ask, expand, retry, sendHint, cancel };
}
