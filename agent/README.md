# @contoso/agent

The AI companion for the vacation portal: a LangChain **v1** agent with local retrieval over the
onboarding handbook and the canonical fictional policy.

Nothing in here talks to the browser. The package exposes one function, `createAssistant`, and the
server owns the HTTP surface.

## Why it is built this way

| Decision | Reason |
| --- | --- |
| Own workspace, not a folder in `server/` | The agent is testable and runnable on its own (`npm run agent:ask`), and the LangChain dependencies stay out of the API package. |
| LangChain v1 `createAgent` | The current generation of the JS library. `AgentExecutor` and the `RetrievalQAChain` style from 0.x are gone. |
| `provider:model` strings through `initChatModel` | Switching between OpenAI, Anthropic, and Gemini is one environment variable and no code path of its own. |
| Local embeddings (transformers.js) | No API key, no token cost for retrieval, works offline, and identical on every group member's machine. |
| SQLite + `sqlite-vec` | A real local vector database in a single file: no server, no Docker, prebuilt for Linux, Windows, Intel and Apple-silicon macOS. Room for conversation memory later. |
| Read-only tools only | The assistant cannot submit or edit a request because no such tool exists. |

## Providers

`ASSISTANT_MODEL` is a `provider:model` string resolved by `initChatModel`. Installed and supported:

| Prefix | Package | Key |
| --- | --- | --- |
| `openai:` | `@langchain/openai` | `OPENAI_API_KEY` |
| `anthropic:` | `@langchain/anthropic` | `ANTHROPIC_API_KEY` |
| `google-genai:` | `@langchain/google-genai` | `GOOGLE_API_KEY` or `GEMINI_API_KEY` |

All three support tool calling, so both assistant modes work with any of them. `get_leave_summary`
takes no arguments, and `@langchain/google-genai` omits `parameters` entirely for an empty schema,
which is what Gemini requires — so the read-only tool set needs no per-provider special casing.

## Modules

| File | Role |
| --- | --- |
| `config.ts` | Every tunable value, read from the environment. Anchors the default corpus and index paths to this package so the ingest CLI and the server agree on one index. |
| `embeddings.ts` | `LocalEmbeddings` (transformers.js, lazy-loaded) and the OpenAI alternative. |
| `corpus.ts` | Builds chunks from `POLICY_SECTIONS` and `docs/*.md`, split on `##` headings, with identifiers derived from the heading rather than position. |
| `store.ts` | The vector index. `sqlite-vec` primary, brute-force JSON fallback, cosine similarity, partitioned by record kind. |
| `retriever.ts` | Ingest and search, including the score threshold. |
| `tools.ts` | The four read-only tools and the validation-code guidance table. |
| `prompts.ts` | The system prompt: boundaries, answer style, per-trigger guidance, and state description. `PROMPT_VERSION` is recorded in session metadata. |
| `assistant.ts` | The agent and chain paths, streaming, sanitization, timeouts, and the assessment guard. |
| `fallback.ts` | The scripted offline responder. |
| `ingest.ts`, `ask.ts` | The two CLIs. |

## The two paths

Both share one prompt, one retriever, and one set of tools. `ASSISTANT_MODE` selects the path.

### `ASSISTANT_MODE=agent` (default)

A tool-calling loop: the model decides what to look up, and may call several tools, or the same tool
more than once, before it answers.

```mermaid
flowchart TD
    A["POST /api/assistant/chat"] --> B{"Server: session allows<br/>assistance?"}
    B -->|no| R["403 ASSISTANCE_NOT_PERMITTED"]
    B -->|yes| C{"Agent: phase is<br/>assessment?"}
    C -->|yes| R2["AssessmentAssistanceError"]
    C -->|no| D["Sanitize message<br/>bound history"]
    D --> E["Build system prompt:<br/>policy facts, boundaries,<br/>trigger, workflow state"]
    E --> F["createAgent loop"]

    subgraph toolloop [Tool-calling loop]
        direction TB
        F --> G["Chat model"]
        G -->|tool calls| H{"Which tool?"}
        H --> T1["search_onboarding_docs"]
        H --> T2["get_leave_summary"]
        H --> T3["explain_validation_error"]
        H --> T4["check_dates"]
        T1 --> V[("sqlite-vec index<br/>cosine top-k")]
        V --> I["Tool results<br/>+ citations collected"]
        T2 --> I
        T3 --> I
        T4 --> I
        I --> G
    end

    G -->|final text| J["Stream token events"]
    J --> K["done: text, citations,<br/>toolsUsed, latencyMs"]
    K --> L{"Conversation<br/>memory on?"}
    L -->|yes| M["Embed turn into<br/>conversation partition"]
    L -->|no| N["Discard turn"]
```

### `ASSISTANT_MODE=chain`

One retrieval, one model call, no tool loop. Lower latency and fully predictable, at the cost of
multi-step lookup.

```mermaid
flowchart TD
    A["POST /api/assistant/chat"] --> B{"Server: session allows<br/>assistance?"}
    B -->|no| R["403 ASSISTANCE_NOT_PERMITTED"]
    B -->|yes| C{"Agent: phase is<br/>assessment?"}
    C -->|yes| R2["AssessmentAssistanceError"]
    C -->|no| D["Sanitize message<br/>bound history"]
    D --> E["Embed the message"]
    E --> F[("sqlite-vec index<br/>cosine top-k")]
    F --> G["Filter by minScore"]
    G --> H["Build system prompt:<br/>policy facts, boundaries,<br/>trigger, state,<br/>retrieved passages"]
    H --> I["Chat model, single call"]
    I --> J["Stream token events"]
    J --> K["done: text, citations,<br/>toolsUsed empty"]
    K --> L{"Conversation<br/>memory on?"}
    L -->|yes| M["Embed turn into<br/>conversation partition"]
    L -->|no| N["Discard turn"]
```

## Tools

All four are read-only.

- `search_onboarding_docs(query)` — retrieval over the handbook and policy. Produces the citations.
- `get_leave_summary()` — the employee's balance, requests, and current form values, from the
  workflow state the server passed in.
- `explain_validation_error(code)` — what a stable validation code means and how to resolve it.
- `check_dates(startDate, endDate, coverageId?)` — runs the same pure `validateVacation` the portal
  uses and reports what *would* happen. It saves nothing and says so in its own output.

## Guards

- **Assessment**: `createAssistant` throws `AssessmentAssistanceError` for an assessment turn. The
  server rejects it first from its own session record; this is the independent second check.
- **No mutation**: there is no write tool. A test asserts the tool inventory and that no tool name
  even sounds like a mutation.
- **Untrusted input**: participant text is truncated to 2,000 characters and stripped of control
  characters. Prior assistant turns are replayed as context, not as trusted assistant messages.
- **Bounded history**: `ASSISTANT_HISTORY_TURNS` turns are replayed, newest first.
- **Timeouts**: every turn is bound by `ASSISTANT_TIMEOUT_MS`, and the server aborts the model call
  if the participant navigates away.

## Conversation memory

Off by default: the spec requires a deliberate decision and participant consent before storing
conversations. With `ASSISTANT_CONVERSATION_MEMORY=true`, each completed turn is embedded and written
to the index under the `conversation` partition, which is already searchable and survives a corpus
re-ingest. Retrieval currently queries the `doc` partition only; making past conversations
retrievable is a one-line change to the `kind` passed in `retriever.search`.

## Adding to the corpus

Drop a markdown file in `docs/` with `##` headings and re-run `npm run agent:ingest`. Anything that
states a policy number must agree with `shared/src/policy.ts` — study validity depends on the
documentation and the assistant teaching identical rules, and a test checks the numbers.

## Tests

```bash
npm run test -w @contoso/agent
```

No network and no API key: the chat model is LangChain's `fakeModel`, retrieval is stubbed where the
model is under test, and the vector-store tests use real `sqlite-vec` in a temporary directory.
