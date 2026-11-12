import { useEffect, useState } from "react";
import { ORGANIZATION_NAME, type HealthResponse } from "@contoso/shared";

export function App() {
  const [status, setStatus] = useState("Connecting to the server…");

  useEffect(() => {
    const controller = new AbortController();
    async function checkHealth() {
      try {
        const response = await fetch("/api/health", { signal: controller.signal });
        if (!response.ok) throw new Error("Health check failed");
        const health: HealthResponse = await response.json();
        setStatus(health.status === "ok" ? "Server connected" : "Server unavailable");
      } catch {
        if (!controller.signal.aborted) setStatus("Server unavailable. Check that the backend is running.");
      }
    }
    void checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <main>
      <p className="eyebrow">{ORGANIZATION_NAME}</p>
      <h1>Vacation portal</h1>
      <p>The project workspace is ready for the vacation-request workflow.</p>
      <p role="status">{status}</p>
    </main>
  );
}
