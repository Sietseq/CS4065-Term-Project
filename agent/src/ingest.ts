/**
 * Builds or rebuilds the local vector index.
 *
 *   npm run agent:ingest
 *
 * Safe to re-run: it replaces the document vectors and leaves any stored conversation memory in
 * place. Run it after editing anything in `docs/` or the policy sections in `@contoso/shared`.
 */
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { loadAgentConfig } from "./config.ts";
import { ingestCorpus } from "./retriever.ts";

if (existsSync(".env")) loadEnvFile(".env");
if (existsSync("../server/.env")) loadEnvFile("../server/.env");

const config = loadAgentConfig();
console.log(`Embedding with ${config.embeddings.provider} model ${config.embeddings.model}.`);
if (config.embeddings.provider === "local") {
  console.log("The first run downloads the embedding model (about 30 MB) and caches it for later runs.");
}

const result = await ingestCorpus(config);
console.log(
  `Indexed ${result.chunks} chunks (${result.dimensions} dimensions) into ${result.indexPath} using the ${result.backend} backend.`,
);
