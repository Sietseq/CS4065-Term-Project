/**
 * Asks the assistant one question from the terminal, so the agent can be exercised without the UI.
 *
 *   npm run agent:ask -- "how much notice do I need?"
 *
 * Add --chain to use the single-pass path, or --state to include a sample workflow state.
 */
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { createSeedRequests } from "@contoso/shared";
import { createAssistant } from "./assistant.ts";
import { loadAgentConfig } from "./config.ts";
import type { WorkflowState } from "./types.ts";

if (existsSync(".env")) loadEnvFile(".env");
if (existsSync("../server/.env")) loadEnvFile("../server/.env");

const args = process.argv.slice(2);
const useChain = args.includes("--chain");
const withState = args.includes("--state");
const question = args.filter(argument => !argument.startsWith("--")).join(" ");

if (!question) {
  console.error('Usage: npm run agent:ask -- "your question" [--chain] [--state]');
  process.exit(1);
}

const config = { ...loadAgentConfig(), ...(useChain ? { mode: "chain" as const } : {}) };
const state: WorkflowState | undefined = withState
  ? { screen: "form", draft: { startDate: "2026-12-07", endDate: "2026-12-11", coverageId: "" }, requests: createSeedRequests() }
  : undefined;

const assistant = await createAssistant({ config });
console.log(`mode=${config.mode} model=${config.model} index=${assistant.backend}\n`);

/** Which key the configured provider needs, for a readable failure message. */
const keyNameFor = (model: string): string => {
  const provider = model.split(":")[0];
  if (provider === "anthropic") return "ANTHROPIC_API_KEY";
  if (provider === "google-genai") return "GOOGLE_API_KEY (or GEMINI_API_KEY)";
  return "OPENAI_API_KEY";
};

try {
  for await (const event of assistant.stream({
    sessionId: "cli",
    phase: "practice",
    trigger: "question",
    message: question,
    history: [],
    state,
  })) {
    if (event.type === "token") process.stdout.write(event.text);
    if (event.type === "tool") process.stdout.write(`\n[tool: ${event.name}]\n`);
    if (event.type === "done") {
      console.log(`\n\n--- ${event.reply.latencyMs} ms, tools: ${event.reply.toolsUsed.join(", ") || "none"}`);
      for (const citation of event.reply.citations) {
        console.log(`    ${citation.id} (${citation.score.toFixed(3)})`);
      }
    }
  }
} catch (error) {
  // A readable message beats a provider stack trace: the usual cause is a missing or wrong key.
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\nThe assistant failed: ${message.split("\n")[0]}`);
  if (/api[ _-]?key|unauthorized|401|403/i.test(message)) {
    console.error(`Check ${keyNameFor(config.model)} in server/.env, or set ASSISTANT_DEV_FALLBACK=true to run without a provider.`);
  }
  process.exitCode = 1;
} finally {
  await assistant.close();
}
