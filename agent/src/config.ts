import path from "node:path";

/**
 * Assistant configuration. Everything that a study operator might reasonably change lives here and
 * is read from the environment, so no threshold or model name is hard-coded into behaviour.
 */

/** Which study phase a request belongs to. Assistance is only ever allowed during practice. */
export type StudyPhase = "practice" | "assessment";

/** `agent` runs the tool-calling loop; `chain` runs a single retrieve-then-answer pass. */
export type AssistantMode = "agent" | "chain";

export type EmbeddingsProvider = "local" | "openai";

export interface RetrievalConfig {
  /** How many chunks are passed to the model. */
  topK: number;
  /** Cosine similarity below which a chunk is treated as irrelevant and dropped. */
  minScore: number;
}

export interface HintConfig {
  /** Idle milliseconds before an automatic inactivity hint may fire. */
  inactivityMs: number;
  /** Minimum milliseconds between two automatic hints. */
  cooldownMs: number;
}

export interface AgentConfig {
  mode: AssistantMode;
  /** A LangChain `provider:model` string, e.g. `openai:gpt-4.1-mini` or `anthropic:claude-...`. */
  model: string;
  temperature: number;
  maxOutputTokens: number;
  /** Hard ceiling on one assistant turn, including tool calls. */
  timeoutMs: number;
  /** How many prior messages of conversation are replayed to the model. */
  historyTurns: number;
  retrieval: RetrievalConfig;
  hints: HintConfig;
  embeddings: { provider: EmbeddingsProvider; model: string };
  /** Directory holding the markdown corpus. */
  docsDir: string;
  /** SQLite file holding the vector index. */
  indexPath: string;
  /**
   * Whether assistant turns are written back into the vector index as retrievable memory.
   * Off by default: the spec requires deliberate configuration and consent before storing
   * conversations.
   */
  conversationMemory: boolean;
  /**
   * Development-only scripted responder, used when no API key is present. Never silently enabled:
   * it must be switched on explicitly and every reply it produces is flagged.
   */
  devFallback: boolean;
}

/** Defaults chosen so that `npm run agent:ask` works with only an API key set. */
export const OPENAI_AGENT_DEFAULTS = {
  mode: "agent" as AssistantMode,
  model: "openai:gpt-4.1-mini",
  temperature: 0.2,
  maxOutputTokens: 600,
  timeoutMs: 20_000,
  historyTurns: 8,
  topK: 4,
  minScore: 0.25,
  inactivityMs: 45_000,
  cooldownMs: 60_000,
  localEmbeddingModel: "Xenova/all-MiniLM-L6-v2",
  openaiEmbeddingModel: "text-embedding-3-small",
} as const;

const num = (value: string | undefined, fallback: number): number => {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Expected a number, received "${value}".`);
  return parsed;
};

const bool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value.trim() === "") return fallback;
  if (["1", "true", "yes", "on"].includes(value.toLowerCase())) return true;
  if (["0", "false", "no", "off"].includes(value.toLowerCase())) return false;
  throw new Error(`Expected a boolean, received "${value}".`);
};

/**
 * The agent package root, used to anchor the default corpus and index paths.
 *
 * Both `npm run agent:ingest` (working directory `agent/`) and the server (working directory
 * `server/`) must agree on one index file. Anchoring the defaults to this package instead of the
 * process working directory is what makes them agree; without it the server would quietly build a
 * second index of its own. An explicit environment value is still honoured as given, resolved
 * against the working directory in the usual way.
 */
const PACKAGE_ROOT = path.resolve(import.meta.dirname, "..");

const oneOf = <T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T => {
  if (value === undefined || value.trim() === "") return fallback;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`Expected one of ${allowed.join(", ")}, received "${value}".`);
  }
  return value as T;
};

export function loadAgentConfig(env: Record<string, string | undefined> = process.env): AgentConfig {
  const provider = oneOf(env.ASSISTANT_EMBEDDINGS, ["local", "openai"] as const, "local");
  return {
    mode: oneOf(env.ASSISTANT_MODE, ["agent", "chain"] as const, OPENAI_AGENT_DEFAULTS.mode),
    model: env.ASSISTANT_MODEL?.trim() || OPENAI_AGENT_DEFAULTS.model,
    temperature: num(env.ASSISTANT_TEMPERATURE, OPENAI_AGENT_DEFAULTS.temperature),
    maxOutputTokens: num(env.ASSISTANT_MAX_TOKENS, OPENAI_AGENT_DEFAULTS.maxOutputTokens),
    timeoutMs: num(env.ASSISTANT_TIMEOUT_MS, OPENAI_AGENT_DEFAULTS.timeoutMs),
    historyTurns: num(env.ASSISTANT_HISTORY_TURNS, OPENAI_AGENT_DEFAULTS.historyTurns),
    retrieval: {
      topK: num(env.ASSISTANT_TOP_K, OPENAI_AGENT_DEFAULTS.topK),
      minScore: num(env.ASSISTANT_MIN_SCORE, OPENAI_AGENT_DEFAULTS.minScore),
    },
    hints: {
      inactivityMs: num(env.ASSISTANT_INACTIVITY_MS, OPENAI_AGENT_DEFAULTS.inactivityMs),
      cooldownMs: num(env.ASSISTANT_HINT_COOLDOWN_MS, OPENAI_AGENT_DEFAULTS.cooldownMs),
    },
    embeddings: {
      provider,
      model:
        env.ASSISTANT_EMBEDDINGS_MODEL?.trim() ||
        (provider === "local" ? OPENAI_AGENT_DEFAULTS.localEmbeddingModel : OPENAI_AGENT_DEFAULTS.openaiEmbeddingModel),
    },
    docsDir: env.ASSISTANT_DOCS_DIR?.trim() || path.join(PACKAGE_ROOT, "..", "docs"),
    indexPath: env.ASSISTANT_INDEX_PATH?.trim() || path.join(PACKAGE_ROOT, ".index", "corpus.db"),
    conversationMemory: bool(env.ASSISTANT_CONVERSATION_MEMORY, false),
    devFallback: bool(env.ASSISTANT_DEV_FALLBACK, false),
  };
}
