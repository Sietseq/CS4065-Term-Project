/**
 * Converts our own message records into the shape assistant-ui renders.
 *
 * Kept in its own module because it is the boundary where a mistake is invisible until runtime:
 * `@assistant-ui/core` throws "status is only supported for assistant messages" if a user message
 * carries a status, which unmounts the whole panel. `panelMessages.test.mjs` runs both roles
 * through the library's own converter to keep that honest.
 */
import type { ThreadMessageLike } from "@assistant-ui/react";
import type { PanelMessage } from "./useAssistantChat";

export function toThreadMessage(message: PanelMessage): ThreadMessageLike {
  const base = {
    role: message.role,
    id: message.id,
    content: [{ type: "text" as const, text: message.text }],
  };

  // Status is only legal on assistant messages; setting it on a user message throws.
  if (message.role !== "assistant") return base;

  return {
    ...base,
    status:
      message.status === "streaming"
        ? { type: "running" as const }
        : message.status === "failed"
          ? { type: "incomplete" as const, reason: "error" as const }
          : { type: "complete" as const, reason: "stop" as const },
  };
}
