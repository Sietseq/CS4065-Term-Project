/**
 * The assistant itself.
 *
 * Two paths share one prompt, one retriever, and one set of tools:
 *
 *  - `agent` (default) runs a LangChain `createAgent` tool-calling loop, so the model decides what
 *    to look up and can combine handbook retrieval with the employee's own state.
 *  - `chain` retrieves once and makes a single model call. Cheaper and more predictable, which is
 *    useful for comparing latency or for falling back if the tool loop misbehaves mid-session.
 *
 * Switching model provider is a configuration change only: `ASSISTANT_MODEL=anthropic:claude-...`
 * is resolved by `initChatModel`, with no code path of its own.
 */
import { HumanMessage, createAgent, initChatModel } from "langchain";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { AIMessageChunk, BaseMessage } from "@langchain/core/messages";
import { loadAgentConfig, type AgentConfig } from "./config.ts";
import { createRetriever, formatContext, type Retriever } from "./retriever.ts";
import { buildSystemPrompt } from "./prompts.ts";
import { createTools } from "./tools.ts";
import { scriptedReply } from "./fallback.ts";
import type { AssistantEvent, AssistantReply, AssistantRequest, AssistantTurn, Citation } from "./types.ts";

export type { AssistantEvent };

/**
 * Thrown when assistance is requested for an assessment session. The server rejects these before
 * calling the assistant; this is the second, independent guard required by the spec, so a client
 * that lies about its phase still cannot reach a model.
 */
export class AssessmentAssistanceError extends Error {
  readonly code = "ASSISTANCE_NOT_PERMITTED";
  constructor() {
    super("Assistance is not available during assessment.");
    this.name = "AssessmentAssistanceError";
  }
}

/** Thrown when the model or provider fails, so the portal can stay usable. */
export class AssistantUnavailableError extends Error {
  readonly code = "ASSISTANT_UNAVAILABLE";
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AssistantUnavailableError";
  }
}

export interface Assistant {
  readonly config: AgentConfig;
  readonly backend: Retriever["backend"];
  /** Runs one turn and resolves with the whole reply. */
  reply(request: AssistantRequest, options?: { signal?: AbortSignal }): Promise<AssistantReply>;
  /** Runs one turn, yielding tokens as they arrive. */
  stream(request: AssistantRequest, options?: { signal?: AbortSignal }): AsyncGenerator<AssistantEvent>;
  close(): Promise<void>;
}

const MAX_MESSAGE_LENGTH = 2_000;

/** Participant text is untrusted: bound its length and strip control characters. */
function sanitize(message: string): string {
  return message.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").slice(0, MAX_MESSAGE_LENGTH).trim();
}

function toMessages(history: AssistantTurn[], message: string, historyTurns: number): BaseMessage[] {
  const recent = history.slice(-historyTurns);
  const messages: BaseMessage[] = [];
  for (const turn of recent) {
    const content = sanitize(turn.content);
    if (!content) continue;
    // Prior assistant text is replayed as context rather than as a trusted assistant turn.
    messages.push(new HumanMessage(turn.role === "user" ? content : `(your previous answer) ${content}`));
  }
  if (message) messages.push(new HumanMessage(message));
  return messages;
}

/** Automatic hints carry no participant text, so they get an explicit instruction instead. */
function hintPrompt(request: AssistantRequest): string {
  if (request.trigger === "error_hint") {
    const codes = request.state?.lastValidationCodes?.join(", ") ?? "unknown";
    return `The employee's last attempt failed validation with: ${codes}. Give them the single most useful hint.`;
  }
  if (request.trigger === "inactivity_hint") {
    return "The employee has gone quiet on this screen. Offer one short, concrete suggestion for their next step.";
  }
  return "";
}

export interface CreateAssistantOptions {
  config?: AgentConfig;
  /** Injectable for tests: any LangChain chat model, including the fake models shipped with v1. */
  model?: BaseChatModel;
  retriever?: Retriever;
}

export async function createAssistant(options: CreateAssistantOptions = {}): Promise<Assistant> {
  const config = options.config ?? loadAgentConfig();
  const retriever = options.retriever ?? (await createRetriever(config));
  const ownsRetriever = !options.retriever;

  let model: BaseChatModel | null = options.model ?? null;
  // An injected model carries its own credentials (or is a fake), so no key check applies to it.
  const modelWasInjected = Boolean(options.model);
  const resolveModel = async (): Promise<BaseChatModel> => {
    if (!model) {
      try {
        model = (await initChatModel(config.model, {
          temperature: config.temperature,
          maxTokens: config.maxOutputTokens,
        })) as unknown as BaseChatModel;
      } catch (error) {
        throw new AssistantUnavailableError(
          `Could not initialise model "${config.model}". Check the provider package and API key.`,
          { cause: error },
        );
      }
    }
    return model;
  };

  /** Per-turn scaffolding: tools close over this turn's state and collect its citations. */
  const prepare = (request: AssistantRequest) => {
    if (request.phase === "assessment") throw new AssessmentAssistanceError();
    const citations = new Map<string, Citation>();
    const toolsUsed: string[] = [];
    const context = {
      retriever,
      state: request.state,
      topK: config.retrieval.topK,
      collector: {
        record(found: Citation[]) {
          for (const citation of found) {
            const existing = citations.get(citation.id);
            if (!existing || existing.score < citation.score) citations.set(citation.id, citation);
          }
        },
      },
    };
    const message = sanitize(request.message) || hintPrompt(request);
    return { citations, toolsUsed, context, message };
  };

  const finish = (
    text: string,
    citations: Map<string, Citation>,
    toolsUsed: string[],
    startedAt: number,
    fallback = false,
  ): AssistantReply => ({
    text: text.trim(),
    citations: [...citations.values()].sort((a, b) => b.score - a.score),
    mode: config.mode,
    model: fallback ? "dev-fallback" : config.model,
    latencyMs: Date.now() - startedAt,
    toolsUsed,
    fallback,
  });

  /** Used when no credentials are configured and the operator has enabled the scripted responder. */
  const runFallback = async (request: AssistantRequest, startedAt: number): Promise<AssistantReply> => {
    const { citations, context, message } = prepare(request);
    const hits = await retriever.search(message, { k: config.retrieval.topK });
    context.collector.record(
      hits.map(hit => ({ id: hit.id, source: hit.source, heading: hit.heading, score: hit.score })),
    );
    return finish(scriptedReply(request, hits), citations, [], startedAt, true);
  };

  /** The environment variable a provider expects, for actionable error messages. */
  const keyVariableFor = (provider: string): string => {
    if (provider === "anthropic") return "ANTHROPIC_API_KEY";
    if (provider === "google-genai") return "GOOGLE_API_KEY (or GEMINI_API_KEY)";
    return "OPENAI_API_KEY";
  };

  /** Which environment variable each supported provider reads its key from. */
  const credentialsPresent = (): boolean => {
    const provider = config.model.split(":")[0];
    if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY);
    if (provider === "anthropic") return Boolean(process.env.ANTHROPIC_API_KEY);
    // Google AI Studio accepts either name; @langchain/google-genai reads both.
    if (provider === "google-genai") return Boolean(process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY);
    return true;
  };

  async function* run(
    request: AssistantRequest,
    signal: AbortSignal | undefined,
  ): AsyncGenerator<AssistantEvent> {
    const startedAt = Date.now();
    // Assessment is refused before anything else: a configuration problem must never be reported
    // in place of "assistance is not permitted here".
    if (request.phase === "assessment") throw new AssessmentAssistanceError();

    if (!modelWasInjected && !credentialsPresent()) {
      if (config.devFallback) {
        const reply = await runFallback(request, startedAt);
        yield { type: "token", text: reply.text };
        yield { type: "done", reply };
        return;
      }
      // Caught before the provider is called, so the panel shows this instead of a raw SDK message
      // about key names the participant has no way to understand.
      const provider = config.model.split(":")[0];
      throw new AssistantUnavailableError(
        `The assistant has no API key configured. Set ${keyVariableFor(provider)} in server/.env, ` +
          "or set ASSISTANT_DEV_FALLBACK=true to run without a provider.",
      );
    }

    const { citations, toolsUsed, context, message } = prepare(request);
    const chatModel = await resolveModel();
    const timeout = AbortSignal.timeout(config.timeoutMs);
    const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let text = "";

    if (config.mode === "chain") {
      // Single pass: retrieve once on the participant's text, then answer.
      const hits = await retriever.search(message, { k: config.retrieval.topK });
      context.collector.record(
        hits.map(hit => ({ id: hit.id, source: hit.source, heading: hit.heading, score: hit.score })),
      );
      const systemPrompt = buildSystemPrompt({
        trigger: request.trigger,
        state: request.state,
        context: formatContext(hits),
      });
      const stream = await chatModel.stream(
        [{ role: "system", content: systemPrompt }, ...toMessages(request.history, message, config.historyTurns)],
        { signal: abort },
      );
      for await (const chunk of stream) {
        const piece = typeof chunk.content === "string" ? chunk.content : chunk.text;
        if (piece) {
          text += piece;
          yield { type: "token", text: piece };
        }
      }
    } else {
      // Tool-calling loop: the model chooses what to retrieve and when.
      const agent = createAgent({
        model: chatModel,
        tools: createTools(context),
        systemPrompt: buildSystemPrompt({ trigger: request.trigger, state: request.state }),
      });
      const stream = await agent.stream(
        { messages: toMessages(request.history, message, config.historyTurns) },
        { streamMode: "messages", signal: abort },
      );
      for await (const [chunk] of stream as AsyncIterable<[AIMessageChunk, unknown]>) {
        if (chunk.getType?.() === "tool") {
          const name = (chunk as { name?: string }).name;
          if (name && !toolsUsed.includes(name)) {
            toolsUsed.push(name);
            yield { type: "tool", name };
          }
          continue;
        }
        if (chunk.getType?.() !== "ai") continue;
        const piece = typeof chunk.content === "string" ? chunk.content : chunk.text;
        if (piece) {
          text += piece;
          yield { type: "token", text: piece };
        }
      }
    }

    const reply = finish(text, citations, toolsUsed, startedAt);
    if (config.conversationMemory && reply.text) {
      await retriever.remember({
        id: `${request.sessionId}:${startedAt}`,
        source: "Past conversation",
        heading: request.trigger,
        text: `Question: ${message}\nAnswer: ${reply.text}`,
      });
    }
    yield { type: "done", reply };
  }

  return {
    config,
    backend: retriever.backend,
    async reply(request, replyOptions = {}) {
      for await (const event of run(request, replyOptions.signal)) {
        if (event.type === "done") return event.reply;
      }
      throw new AssistantUnavailableError("The assistant produced no reply.");
    },
    stream(request, streamOptions = {}) {
      return run(request, streamOptions.signal);
    },
    async close() {
      if (ownsRetriever) await retriever.close();
    },
  };
}
