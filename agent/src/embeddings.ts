/**
 * Embedding providers. `local` runs a small ONNX sentence-transformer inside Node through
 * transformers.js: no API key, no token cost, and it works offline once the model is cached, which
 * keeps the study reproducible on every group member's machine. `openai` is available for
 * comparison and costs tokens.
 */
import { Embeddings } from "@langchain/core/embeddings";
import type { AgentConfig } from "./config.ts";

/** Minimal shape of the transformers.js feature-extraction pipeline that we rely on. */
type ExtractorOutput = { tolist(): number[][] };
type Extractor = (
  input: string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<ExtractorOutput>;

/**
 * Sentence-transformer embeddings running in-process. The model is loaded lazily on first use and
 * reused afterwards, because loading costs several seconds while embedding costs milliseconds.
 */
export class LocalEmbeddings extends Embeddings {
  readonly model: string;
  #extractor: Promise<Extractor> | null = null;

  constructor(model: string) {
    super({});
    this.model = model;
  }

  async #pipeline(): Promise<Extractor> {
    if (!this.#extractor) {
      this.#extractor = (async () => {
        const { pipeline } = await import("@huggingface/transformers");
        // q8 keeps the download small; accuracy is more than enough for a handbook-sized corpus.
        return (await pipeline("feature-extraction", this.model, { dtype: "q8" })) as unknown as Extractor;
      })();
    }
    return this.#extractor;
  }

  async embedDocuments(documents: string[]): Promise<number[][]> {
    if (documents.length === 0) return [];
    const extract = await this.#pipeline();
    // `normalize` makes every vector unit length, so a dot product is already cosine similarity.
    const output = await extract(documents, { pooling: "mean", normalize: true });
    return output.tolist();
  }

  async embedQuery(document: string): Promise<number[]> {
    const [vector] = await this.embedDocuments([document]);
    if (!vector) throw new Error("The embedding model returned no vector.");
    return vector;
  }
}

/** Builds the embeddings instance named by the configuration. */
export async function createEmbeddings(config: AgentConfig): Promise<Embeddings> {
  if (config.embeddings.provider === "local") return new LocalEmbeddings(config.embeddings.model);
  const { OpenAIEmbeddings } = await import("@langchain/openai");
  return new OpenAIEmbeddings({ model: config.embeddings.model });
}

/**
 * A stable identifier for the embedding space. Vectors from different models are not comparable and
 * may differ in length, so the index records this and rebuilds itself when it changes.
 */
export function embeddingSpaceId(config: AgentConfig): string {
  return `${config.embeddings.provider}:${config.embeddings.model}`;
}
