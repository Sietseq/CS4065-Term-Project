/** Public surface of `@contoso/agent`. The server imports only from here. */
export {
  AssessmentAssistanceError,
  AssistantUnavailableError,
  createAssistant,
  type Assistant,
  type AssistantEvent,
  type CreateAssistantOptions,
} from "./assistant.ts";
export { OPENAI_AGENT_DEFAULTS, loadAgentConfig, type AgentConfig, type AssistantMode, type StudyPhase } from "./config.ts";
export { loadCorpus, markdownChunks, policyChunks, policyFacts, type Chunk } from "./corpus.ts";
export { createEmbeddings, embeddingSpaceId, LocalEmbeddings } from "./embeddings.ts";
export { PROMPT_VERSION, buildSystemPrompt, describeState } from "./prompts.ts";
export { createRetriever, formatContext, ingestCorpus, type IngestResult, type Retriever } from "./retriever.ts";
export { cosineSimilarity, openVectorStore, type SearchHit, type VectorStore } from "./store.ts";
export { VALIDATION_GUIDANCE, createTools } from "./tools.ts";
export type {
  AssistantReply,
  AssistantRequest,
  AssistantTrigger,
  AssistantTurn,
  Citation,
  PortalScreen,
  WorkflowState,
} from "./types.ts";
