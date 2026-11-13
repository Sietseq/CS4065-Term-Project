/**
 * The single seam for study instrumentation.
 *
 * Every assistant-related event goes through `emitStudyEvent`, so when the typed event client and
 * its JSONL endpoint land (milestone 3) only this module changes. Nothing else in the panel may log
 * on its own.
 *
 * Payloads carry identifiers, codes, counts, and durations only. Message text, notes, and names are
 * never included: the spec forbids putting chat text into interaction events.
 */
import type { AssistantTrigger } from "@contoso/shared";

export type StudyEventName =
  | "assistant_message_sent"
  | "assistant_response_received"
  | "assistant_request_failed"
  | "hint_shown"
  | "hint_expanded";

export interface StudyEventPayload {
  /** Opaque session identifier. */
  sessionId?: string;
  /** Identifier of the panel message the event concerns. */
  messageId?: string;
  trigger?: AssistantTrigger;
  /** Length of the participant's text. The text itself is deliberately not recorded. */
  messageLength?: number;
  latencyMs?: number;
  citationCount?: number;
  toolsUsed?: string[];
  /** Stable validation codes, never free text. */
  validationCodes?: string[];
  code?: string;
  fallback?: boolean;
  retry?: boolean;
}

export function emitStudyEvent(name: StudyEventName, payload: StudyEventPayload): void {
  // Placeholder sink. The real event client will add eventId, schemaVersion, timestamps, condition,
  // phase, mode, and task identifiers, and will queue events for the backend.
  if (import.meta.env.DEV) console.debug("[study-event]", name, payload);
}
