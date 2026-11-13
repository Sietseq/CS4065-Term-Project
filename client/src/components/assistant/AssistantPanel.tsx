/**
 * The AI companion panel for assisted practice.
 *
 * assistant-ui renders the thread and composer through its external-store runtime, so it reads our
 * message array and never owns conversation state. Everything the study depends on — message
 * identity, retry, automatic hints, instrumentation — stays in `useAssistantChat` and
 * `useHintTriggers`.
 *
 * This component is rendered only by the AI-learning page. In assessment it does not exist in the
 * tree at all, and the server refuses assistant calls for those sessions independently.
 */
import { createContext, useCallback, useContext, useMemo } from "react";
import {
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiState,
  useExternalStoreRuntime,
} from "@assistant-ui/react";
import type { WorkflowState } from "@contoso/shared";
import type { VacationPortalController } from "../../hooks/useVacationPortal";
import { attrs } from "../vacation/utils";
import { Icon } from "../vacation/Icon";
import { MarkdownText, PlainText } from "./MarkdownText";
import { toThreadMessage } from "./toThreadMessage";
import { useAssistantChat, type PanelMessage } from "./useAssistantChat";
import { useHintTriggers } from "./useHintTriggers";

/** What the agent is doing while it works, so the wait is explained rather than silent. */
const TOOL_PROGRESS: Record<string, string> = {
  search_onboarding_docs: "Looking up the handbook…",
  get_leave_summary: "Checking your leave balance…",
  explain_validation_error: "Checking the validation rules…",
  check_dates: "Checking those dates…",
};

/** Maps the portal's view name onto the vocabulary the agent is given. */
const screenOf = (view: VacationPortalController["view"]): WorkflowState["screen"] =>
  view === "dashboard" ? "overview" : view;

/** The minimal, note-free workflow state the assistant may see. */
function toWorkflowState(portal: VacationPortalController): WorkflowState {
  return {
    screen: screenOf(portal.view),
    editingId: portal.editingId,
    draft: {
      startDate: portal.draft.startDate,
      endDate: portal.draft.endDate,
      coverageId: portal.draft.coverageId,
    },
    requests: portal.requests,
    lastValidationCodes: portal.issues.map(issue => issue.code),
  };
}

interface PanelContextValue {
  messages: PanelMessage[];
  retry: (messageId: string) => void;
  expand: (messageId: string) => void;
}

const PanelContext = createContext<PanelContextValue | null>(null);

const usePanel = (): PanelContextValue => {
  const value = useContext(PanelContext);
  if (!value) throw new Error("Assistant panel context is missing.");
  return value;
};

/** Citations, retry, and the explicit request for more detail all hang off our own message record. */
function PanelMessageView() {
  const id = useAuiState(state => state.message.id);
  const { messages, retry, expand } = usePanel();
  const message = messages.find(entry => entry.id === id);
  const isAutomatic = message?.trigger === "error_hint" || message?.trigger === "inactivity_hint";

  return (
    <MessagePrimitive.Root
      className={`assistant-message assistant-message-${message?.role ?? "assistant"}`}
      data-testid={`assistant-message-${message?.role ?? "assistant"}`}
      data-trigger={message?.trigger}
    >
      {isAutomatic && (
        <p className="assistant-hint-label">
          {message?.trigger === "error_hint" ? "Hint about the last error" : "Suggestion"}
        </p>
      )}

      <div className="assistant-message-text">
        {/* Only the assistant's own text is markdown; the participant's is shown as typed. */}
        <MessagePrimitive.Parts
          components={{ Text: message?.role === "user" ? PlainText : MarkdownText }}
        />
      </div>

      {message?.status === "streaming" && message.text === "" && (
        <p className="assistant-pending" role="status" data-testid="assistant-progress">
          {(message.activeTool && TOOL_PROGRESS[message.activeTool]) ?? "Thinking…"}
        </p>
      )}

      {message?.fallback && (
        <p className="assistant-fallback-label">
          Scripted development reply. Not the real assistant.
        </p>
      )}

      {message?.status === "failed" && (
        <div className="assistant-error" role="alert">
          <p>{message.error?.message ?? "The assistant could not be reached."}</p>
          <button
            type="button"
            className="text-button"
            {...attrs("assistant-retry")}
            onClick={() => retry(message.id)}
          >
            Try again
          </button>
        </div>
      )}

      {message?.role === "assistant" && message.status === "complete" && (
        <div className="assistant-message-actions">
          <button
            type="button"
            className="text-button"
            {...attrs("assistant-expand")}
            onClick={() => expand(message.id)}
          >
            Explain in more detail
          </button>
        </div>
      )}

      {message?.citations && message.citations.length > 0 && (
        <details className="assistant-citations">
          <summary {...attrs("assistant-citations")}>
            Based on {message.citations.length} handbook{" "}
            {message.citations.length === 1 ? "section" : "sections"}
          </summary>
          <ul>
            {message.citations.map(citation => (
              <li key={citation.id}>
                {citation.source} — {citation.heading}
              </li>
            ))}
          </ul>
        </details>
      )}
    </MessagePrimitive.Root>
  );
}

export interface AssistantPanelProps {
  /** Null until the study session exists; the composer stays disabled until then. */
  sessionId: string | null;
  /** Set when the session could not be created, so the panel can explain itself. */
  sessionError?: string;
  portal: VacationPortalController;
  hints: { inactivityMs: number; cooldownMs: number };
  /**
   * Development only. Lets a turn recover when the API has forgotten the session, which happens
   * whenever the dev server restarts. Omitted in a study run, where a participant's session must
   * never change underneath them.
   */
  onSessionLost?: () => Promise<string | null>;
}

export function AssistantPanel({ sessionId, sessionError, portal, hints, onSessionLost }: AssistantPanelProps) {
  const getState = useCallback(() => toWorkflowState(portal), [portal]);
  const { messages, isRunning, ask, expand, retry, sendHint } = useAssistantChat({
    sessionId,
    getState,
    onSessionLost,
  });

  const validationCodes = useMemo(() => portal.issues.map(issue => issue.code), [portal.issues]);

  // Changes on meaningful workflow progress, which resets the idle clock.
  const activityKey = `${portal.view}:${portal.editingId ?? ""}:${portal.requests.length}:${portal.draft.startDate}:${portal.draft.endDate}:${portal.draft.coverageId}`;

  useHintTriggers({
    enabled: Boolean(sessionId),
    responseLoading: isRunning,
    validationCodes,
    activityKey,
    inactivityMs: hints.inactivityMs,
    cooldownMs: hints.cooldownMs,
    onHint: sendHint,
  });

  const runtime = useExternalStoreRuntime({
    isRunning,
    messages,
    isDisabled: !sessionId,
    convertMessage: toThreadMessage,
    onNew: async message => {
      const text = message.content
        .filter((part): part is { type: "text"; text: string } => part.type === "text")
        .map(part => part.text)
        .join("");
      ask(text);
    },
  });

  const panelContext = useMemo<PanelContextValue>(() => ({ messages, retry, expand }), [messages, retry, expand]);

  return (
    <aside className="companion" aria-label="Onboarding assistant" {...attrs("assistant-panel")}>
      <header className="companion-header">
        <h2>
          <Icon name="grid" size={16} /> Onboarding assistant
        </h2>
        <p>Ask about the time-off rules or how to use this portal. It explains; you make the changes.</p>
      </header>

      {sessionError && (
        <p className="assistant-error" role="alert">
          {sessionError} The portal still works without the assistant.
        </p>
      )}

      <PanelContext.Provider value={panelContext}>
        <AssistantRuntimeProvider runtime={runtime}>
          <ThreadPrimitive.Root className="assistant-thread">
            <ThreadPrimitive.Viewport className="assistant-scroll" autoScroll>
              <ThreadPrimitive.Empty>
                <div className="assistant-empty">
                  <p>Try asking:</p>
                  <ul>
                    <li>“How much notice do I need?”</li>
                    <li>“Do weekends count against my leave?”</li>
                    <li>“Can I change a request I already sent?”</li>
                  </ul>
                </div>
              </ThreadPrimitive.Empty>
              <ThreadPrimitive.Messages components={{ Message: PanelMessageView }} />
            </ThreadPrimitive.Viewport>

            <ComposerPrimitive.Root className="assistant-composer">
              <label className="sr-only" htmlFor="assistant-input">
                Message the onboarding assistant
              </label>
              <ComposerPrimitive.Input
                id="assistant-input"
                className="assistant-input"
                placeholder={sessionId ? "Ask a question…" : "Connecting…"}
                rows={2}
                {...attrs("assistant-input")}
              />
              <div className="assistant-composer-actions">
                {isRunning ? (
                  <ComposerPrimitive.Cancel className="text-button" {...attrs("assistant-cancel")}>
                    Stop
                  </ComposerPrimitive.Cancel>
                ) : (
                  <ComposerPrimitive.Send className="button button-primary" {...attrs("assistant-send")}>
                    Send
                  </ComposerPrimitive.Send>
                )}
              </div>
            </ComposerPrimitive.Root>
          </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
      </PanelContext.Provider>

      <p className="companion-footnote">
        Fictional study assistant. It cannot submit or change requests for you.
      </p>
    </aside>
  );
}
