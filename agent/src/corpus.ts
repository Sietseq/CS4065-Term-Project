/**
 * Builds the retrievable corpus. Two sources feed it:
 *
 *  1. `POLICY_SECTIONS` from `@contoso/shared`, which is the canonical fictional policy that the
 *     portal, the Standard-mode handbook, and the assistant must all agree on.
 *  2. The markdown in `docs/`, split on `##` headings, which carries the longer onboarding prose.
 *
 * Chunk identifiers are derived from the source and heading rather than from position, so a chunk
 * keeps its identity when the surrounding document is edited and citations stay meaningful.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { POLICY_SECTIONS, STUDY_POLICY } from "@contoso/shared";

export interface Chunk {
  /** Stable identifier, e.g. `policy#balance` or `onboarding-handbook#how-leave-days-are-counted`. */
  id: string;
  /** Human-readable origin used when the assistant cites its sources. */
  source: string;
  heading: string;
  text: string;
}

const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The canonical policy, one chunk per section. */
export function policyChunks(): Chunk[] {
  return POLICY_SECTIONS.map(section => ({
    id: `policy#${section.id}`,
    source: "Vacation policy",
    heading: section.title,
    text: `${section.title}\n\n${section.text}`,
  }));
}

/** Splits one markdown document into chunks on its `##` headings. */
export function markdownChunks(fileName: string, markdown: string): Chunk[] {
  const docId = fileName.replace(/\.md$/, "");
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? docId;
  const sections = markdown.split(/^##\s+/m).slice(1);
  return sections.flatMap(section => {
    const lines = section.split("\n");
    const heading = (lines.shift() ?? "").trim();
    const body = lines.join("\n").trim();
    if (!heading || !body) return [];
    return [{
      id: `${docId}#${slug(heading)}`,
      source: title,
      heading,
      // The heading is repeated inside the text so that it contributes to the embedding.
      text: `${heading}\n\n${body}`,
    }];
  });
}

/** Reads every markdown file in `docsDir` and returns the whole corpus, policy included. */
export async function loadCorpus(docsDir: string): Promise<Chunk[]> {
  const chunks = policyChunks();
  let fileNames: string[] = [];
  try {
    fileNames = (await readdir(docsDir)).filter(name => name.endsWith(".md")).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return chunks;
  }
  for (const fileName of fileNames) {
    const markdown = await readFile(path.join(docsDir, fileName), "utf8");
    chunks.push(...markdownChunks(fileName, markdown));
  }
  const seen = new Set<string>();
  for (const chunk of chunks) {
    if (seen.has(chunk.id)) throw new Error(`Duplicate chunk identifier "${chunk.id}".`);
    seen.add(chunk.id);
  }
  return chunks;
}

/**
 * A short, always-included statement of the numbers the assistant must never get wrong. Retrieval
 * can miss, but these few facts are cheap enough to pin into the system prompt every turn.
 */
export function policyFacts(policy = STUDY_POLICY): string {
  return [
    `Study reference date (stands in for today): ${policy.referenceDate}.`,
    `Minimum notice: a start date at least ${policy.noticeDays} calendar days after the reference date.`,
    `Annual allowance: ${policy.annualAllowance} fictional leave days.`,
    "Start and end dates are inclusive. Monday to Friday count as leave days. Public holidays are not excluded.",
    "Pending and approved requests reserve leave; rejected requests do not.",
    "Requests must not overlap a pending or approved request, including weekend dates inside it.",
    "A coverage colleague is required and cannot be the requesting employee.",
    "Only pending requests can be edited; editing preserves the identifier and pending status.",
  ].join("\n");
}
