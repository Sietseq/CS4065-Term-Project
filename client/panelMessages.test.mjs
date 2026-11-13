import test from "node:test";
import assert from "node:assert/strict";
import { fromThreadMessageLike } from "@assistant-ui/core";
import { toThreadMessage } from "./src/components/assistant/toThreadMessage.ts";

/** The library's own converter is the real judge: it throws on an illegal message shape. */
const convert = message =>
  fromThreadMessageLike(toThreadMessage(message), message.id, { type: "complete", reason: "stop" });

const user = { id: "u1", role: "user", text: "do weekends count?", status: "complete" };

test("a participant message converts without a status", () => {
  // Regression: setting `status` on a user message makes @assistant-ui/core throw
  // "status is only supported for assistant messages", which unmounted the whole panel
  // the moment a query was sent.
  assert.doesNotThrow(() => convert(user));
  assert.equal("status" in toThreadMessage(user), false);
  const converted = convert(user);
  assert.equal(converted.role, "user");
  assert.deepEqual(converted.content, [{ type: "text", text: "do weekends count?" }]);
});

test("every participant message status is safe to render", () => {
  for (const status of ["streaming", "complete", "failed"]) {
    assert.doesNotThrow(() => convert({ ...user, status }), `user message with status ${status} threw`);
  }
});

test("assistant messages carry a status the runtime understands", () => {
  const streaming = convert({ id: "a1", role: "assistant", text: "", status: "streaming" });
  assert.deepEqual(streaming.status, { type: "running" });

  const complete = convert({ id: "a2", role: "assistant", text: "Five days.", status: "complete" });
  assert.deepEqual(complete.status, { type: "complete", reason: "stop" });

  const failed = convert({ id: "a3", role: "assistant", text: "", status: "failed" });
  assert.deepEqual(failed.status, { type: "incomplete", reason: "error" });
});

test("message identity is preserved so retries do not duplicate a turn", () => {
  assert.equal(convert({ id: "keep-me", role: "assistant", text: "x", status: "complete" }).id, "keep-me");
  assert.equal(convert(user).id, "u1");
});

test("an empty streaming message still converts, since the placeholder renders before any token", () => {
  assert.doesNotThrow(() => convert({ id: "a4", role: "assistant", text: "", status: "streaming" }));
});
