/**
 * Ingest and search over the local index. `ingestCorpus` is idempotent: it replaces the `doc`
 * partition and leaves conversation memory alone, so rebuilding the handbook never discards
 * anything else.
 */
import type { Embeddings } from "@langchain/core/embeddings";
import type { AgentConfig } from "./config.ts";
import { loadCorpus, type Chunk } from "./corpus.ts";
import { createEmbeddings, embeddingSpaceId } from "./embeddings.ts";
import { openVectorStore, type RecordKind, type SearchHit, type VectorRecord, type VectorStore } from "./store.ts";

export interface Retriever {
  readonly backend: VectorStore["backend"];
  /** Returns the chunks most similar to `query`, already filtered by `minScore`. */
  search(query: string, options?: { kind?: RecordKind; k?: number }): Promise<SearchHit[]>;
  /** Adds a conversation turn to the index. Only used when conversation memory is enabled. */
  remember(record: { id: string; source: string; heading: string; text: string }): Promise<void>;
  count(kind?: RecordKind): Promise<number>;
  close(): Promise<void>;
}

async function embedChunks(embeddings: Embeddings, chunks: Chunk[], kind: RecordKind): Promise<VectorRecord[]> {
  const vectors = await embeddings.embedDocuments(chunks.map(chunk => chunk.text));
  return chunks.map((chunk, index) => {
    const embedding = vectors[index];
    if (!embedding) throw new Error(`No embedding returned for chunk "${chunk.id}".`);
    return { ...chunk, kind, embedding };
  });
}

export interface IngestResult {
  chunks: number;
  dimensions: number;
  backend: VectorStore["backend"];
  indexPath: string;
}

/** Embeds the corpus and writes it to the index, replacing any previous document vectors. */
export async function ingestCorpus(config: AgentConfig): Promise<IngestResult> {
  const chunks = await loadCorpus(config.docsDir);
  if (chunks.length === 0) throw new Error(`No corpus found. Checked policy sections and ${config.docsDir}.`);
  const embeddings = await createEmbeddings(config);
  const records = await embedChunks(embeddings, chunks, "doc");
  const dimensions = records[0]?.embedding.length ?? 0;
  if (!dimensions) throw new Error("The embedding model returned empty vectors.");
  const store = await openVectorStore({
    indexPath: config.indexPath,
    dimensions,
    spaceId: embeddingSpaceId(config),
  });
  try {
    await store.replaceKind("doc", records);
    return { chunks: records.length, dimensions, backend: store.backend, indexPath: config.indexPath };
  } finally {
    await store.close();
  }
}

/**
 * Opens the index for querying, ingesting first when it is empty so that a fresh clone works
 * without a separate setup step.
 */
export async function createRetriever(config: AgentConfig): Promise<Retriever> {
  const embeddings = await createEmbeddings(config);
  const probe = await embeddings.embedQuery("vacation policy");
  const store = await openVectorStore({
    indexPath: config.indexPath,
    dimensions: probe.length,
    spaceId: embeddingSpaceId(config),
  });

  if ((await store.count("doc")) === 0) {
    const chunks = await loadCorpus(config.docsDir);
    if (chunks.length > 0) await store.replaceKind("doc", await embedChunks(embeddings, chunks, "doc"));
  }

  return {
    backend: store.backend,
    async search(query, options = {}) {
      const trimmed = query.trim();
      if (!trimmed) return [];
      const embedding = await embeddings.embedQuery(trimmed);
      const hits = await store.search(embedding, {
        kind: options.kind ?? "doc",
        k: options.k ?? config.retrieval.topK,
      });
      return hits.filter(hit => hit.score >= config.retrieval.minScore);
    },
    async remember(record) {
      if (!config.conversationMemory) return;
      const [embedding] = await embeddings.embedDocuments([record.text]);
      if (!embedding) return;
      await store.add([{ ...record, kind: "conversation", embedding }]);
    },
    count: kind => store.count(kind),
    close: () => store.close(),
  };
}

/** Renders hits as the numbered, citable context block that goes into the prompt. */
export function formatContext(hits: SearchHit[]): string {
  if (hits.length === 0) return "No handbook passage matched this question.";
  return hits
    .map((hit, index) => `[${index + 1}] ${hit.source} — ${hit.heading} (${hit.id})\n${hit.text}`)
    .join("\n\n");
}
