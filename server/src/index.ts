import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import express from "express";
import type { HealthResponse } from "@contoso/shared";
import { registerAssistantRoutes } from "./assistantRoutes.ts";
import { registerSessionRoutes } from "./sessionRoutes.ts";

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
registerAssistantRoutes(app);

app.listen(port, "127.0.0.1", () => {
  console.log(`Contoso API listening on http://127.0.0.1:${port}`);
});
