import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import express from "express";
import type { HealthResponse } from "@contoso/shared";
import { loadAgentConfig } from "@contoso/agent";
import { registerAssistantRoutes } from "./assistantRoutes.ts";
import { registerSessionRoutes } from "./sessionRoutes.ts";
import { registerVacationRoutes } from "./vacationRoutes.ts";

/**
 * The portal runs fine without the assistant, so a missing key is a warning rather than a failure.
 * It is reported at boot because the alternative is discovering it from a participant's panel.
 */
function warnIfAssistantUnconfigured(): void {
  const config = loadAgentConfig();
  const provider = config.model.split(":")[0];
  const keys: Record<string, string[]> = {
    openai: ["OPENAI_API_KEY"],
    anthropic: ["ANTHROPIC_API_KEY"],
    "google-genai": ["GOOGLE_API_KEY", "GEMINI_API_KEY"],
  };
  const expected = keys[provider];
  if (!expected || expected.some(name => process.env[name])) return;
  if (config.devFallback) {
    console.warn(`[assistant] No key for "${provider}". Using scripted development replies.`);
    return;
  }
  console.warn(
    `[assistant] No key for "${provider}" (${config.model}). Set ${expected.join(" or ")} in server/.env, ` +
      "or ASSISTANT_DEV_FALLBACK=true. The portal works; the assistant will report it is unavailable.",
  );
}

if (existsSync(".env")) loadEnvFile(".env");

const app = express();
const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
app.get("/api/health", (_request, response) => {
  const health: HealthResponse = { status: "ok" };
  response.json(health);
});

registerSessionRoutes(app);
registerVacationRoutes(app);
registerAssistantRoutes(app);
warnIfAssistantUnconfigured();

app.listen(port, "127.0.0.1", () => {
  console.log(`Contoso API listening on http://127.0.0.1:${port}`);
});
