/**
 * A scripted responder for development without an API key. It is never enabled implicitly: the
 * operator must set ASSISTANT_DEV_FALLBACK, and every reply it produces is marked `fallback: true`
 * so it can be excluded from study data and labelled in the UI.
 */
import type { SearchHit } from "./store.ts";
import { VALIDATION_GUIDANCE } from "./tools.ts";
import type { AssistantRequest } from "./types.ts";

const PREFIX = "[scripted development reply, not the real assistant]";
const MAX_QUOTE = 400;

/** Chunk text begins with its own heading; the body is what is worth quoting. */
function body(hit: SearchHit): string {
  const text = hit.text.startsWith(hit.heading) ? hit.text.slice(hit.heading.length) : hit.text;
  return text.replace(/\s+/g, " ").trim();
}

export function scriptedReply(request: AssistantRequest, hits: SearchHit[]): string {
  const code = request.state?.lastValidationCodes?.[0];
  if (code && VALIDATION_GUIDANCE[code]) return `${PREFIX} ${VALIDATION_GUIDANCE[code]}`;

  const first = hits[0];
  if (first) {
    const quote = body(first);
    const trimmed = quote.length > MAX_QUOTE ? `${quote.slice(0, MAX_QUOTE).trimEnd()}…` : quote;
    return `${PREFIX} From "${first.heading}": ${trimmed}`;
  }
  return `${PREFIX} No handbook passage matched that. Try asking about notice, balances, overlapping dates, coverage, or editing a pending request.`;
}
