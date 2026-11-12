/**
 * The assistant wire contract, shared by the client, the server, and the agent.
 *
 * These types live here rather than in `@contoso/agent` so that the browser bundle never imports
 * the agent package, and so the study's phase and condition vocabulary has one definition.
 */
import type { ValidationIssue, VacationRequest } from "./policy.js";

/** The participant's assigned study condition. Retained during assessment, never acted on there. */
export type StudyCondition = "documentation" | "ai";

/** Which phase a session is in. Assistance is only ever permitted during practice. */
export type StudyPhase = "practice" | "assessment";

/** `agent` runs the tool-calling loop; `chain` runs a single retrieve-then-answer pass. */
export type AssistantMode = "agent" | "chain";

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
  mode: AssistantMode;
  model: string;
  latencyMs: number;
  /** Names of tools the model actually called, for the study log. */
  toolsUsed: string[];
  /** True when the scripted development responder produced this reply. */
  fallback: boolean;
}

/** One streamed piece of an assistant turn, as delivered by the server-sent event stream. */
export type AssistantEvent =
  | { type: "token"; text: string }
  | { type: "tool"; name: string }
  | { type: "done"; reply: AssistantReply }
  | { type: "error"; code: string; message: string };

/** Stable error codes the assistant endpoints return. */
export type AssistantErrorCode =
  | "INVALID_REQUEST"
  | "UNKNOWN_SESSION"
  | "ASSISTANCE_NOT_PERMITTED"
  | "ASSISTANT_UNAVAILABLE"
  | "ASSISTANT_ABORTED";

/** Session metadata as returned by the session routes. */
export interface StudySession {
  sessionId: string;
  participantId: string;
  condition: StudyCondition;
  phase: StudyPhase;
  createdAt: string;
  usedDevFallback: boolean;
}

/** Hint timing and assistant settings the client is allowed to know. */
export interface AssistantClientConfig {
  hints: { inactivityMs: number; cooldownMs: number };
  mode: AssistantMode;
  model: string;
  devFallback: boolean;
}
