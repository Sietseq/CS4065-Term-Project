/**
 * The contract between the portal and the assistant. The server builds an `AssistantRequest`; the
 * client only ever sees `AssistantReply` data.
 */
import type { RequestStatus, ValidationIssue, VacationRequest } from "@contoso/shared";
import type { StudyPhase } from "./config.ts";

/** Which screen the participant is looking at, used to make guidance specific. */
export type PortalScreen = "overview" | "requests" | "details" | "form" | "review";

/**
 * The minimal workflow state the assistant is allowed to see. Deliberately excludes the free-text
 * note and anything not needed to explain policy or navigation.
 */
export interface WorkflowState {
  screen: PortalScreen;
  /** Identifier of the request being edited, when the participant is editing one. */
  editingId?: string;
  /** The in-progress form values, without the note. */
  draft?: { startDate: string; endDate: string; coverageId: string };
  requests: VacationRequest[];
  /** Validation codes from the participant's most recent failed attempt, if any. */
  lastValidationCodes?: ValidationIssue["code"][];
}

/** Why the assistant was invoked. Hints are generated, questions are typed by the participant. */
export type AssistantTrigger = "question" | "error_hint" | "inactivity_hint" | "expand";

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantRequest {
  sessionId: string;
  phase: StudyPhase;
  trigger: AssistantTrigger;
  /** Participant text. Empty for automatic hints. Always treated as untrusted input. */
  message: string;
  history: AssistantTurn[];
  state?: WorkflowState;
}

export interface Citation {
  /** Stable chunk identifier, e.g. `onboarding-handbook#choosing-a-coverage-colleague`. */
  id: string;
  source: string;
  heading: string;
  score: number;
}

export interface AssistantReply {
  text: string;
  citations: Citation[];
  /** `agent` when the tool-calling loop ran, `chain` for the single-pass path. */
  mode: "agent" | "chain";
  model: string;
  latencyMs: number;
  /** Names of tools the model actually called, for the study log. */
  toolsUsed: string[];
  /** True when the scripted development responder produced this reply. */
  fallback: boolean;
}

/** Status filters offered by the requests list, re-exported for convenience. */
export type { RequestStatus };
