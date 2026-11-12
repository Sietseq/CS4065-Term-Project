/**
 * Contains a crash inside the companion panel.
 *
 * The portal must stay usable even when assistance fails, and an uncaught exception in the chat
 * library would otherwise unmount the entire page and end a participant's session. This keeps the
 * failure inside the panel and leaves the vacation workflow untouched.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { emitStudyEvent } from "./studyEvents";

interface Props {
  sessionId: string | null;
  children: ReactNode;
}

interface State {
  message: string | null;
}

export class PanelErrorBoundary extends Component<Props, State> {
  state: State = { message: null };

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : "The assistant panel stopped working." };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    emitStudyEvent("assistant_request_failed", {
      sessionId: this.props.sessionId ?? undefined,
      code: "ASSISTANT_PANEL_CRASHED",
    });
    // Keep the detail in the console for the researcher; never shown to the participant.
    console.error("[assistant panel]", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.message === null) return this.props.children;
    return (
      <aside className="companion" aria-label="Onboarding assistant" data-testid="assistant-panel-crashed">
        <div className="assistant-error" role="alert">
          <p>The assistant stopped working.</p>
          <p>Your requests and the rest of the portal are unaffected.</p>
        </div>
      </aside>
    );
  }
}
