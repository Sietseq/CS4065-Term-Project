/**
 * The assistant contract. The types themselves live in `@contoso/shared` so that the client can use
 * them without importing this package; this module re-exports them as the agent's public surface.
 */
export type {
  AssistantEvent,
  AssistantMode,
  AssistantReply,
  AssistantRequest,
  AssistantTrigger,
  AssistantTurn,
  Citation,
  PortalScreen,
  RequestStatus,
  StudyCondition,
  StudyPhase,
  WorkflowState,
} from "@contoso/shared";
