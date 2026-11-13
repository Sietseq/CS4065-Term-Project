import test from "node:test";
import assert from "node:assert/strict";
import { decideHint, errorKey, nextHintDelay } from "./src/components/assistant/hintPolicy.ts";

const config = { inactivityMs: 45_000, cooldownMs: 60_000 };
const NOW = 1_000_000;

const state = (overrides = {}) => ({
  enabled: true,
  pageHidden: false,
  responseLoading: false,
  lastActivityAt: NOW,
  lastHintAt: null,
  pendingErrorKey: null,
  hintedErrorKey: null,
  ...overrides,
});

test("validation failures fingerprint independently of code order", () => {
  assert.equal(errorKey(["OVERLAP", "BALANCE"]), errorKey(["BALANCE", "OVERLAP"]));
  assert.equal(errorKey([]), null);
  assert.notEqual(errorKey(["OVERLAP"]), errorKey(["OVERLAP", "BALANCE"]));
});

test("no hint fires outside assisted practice", () => {
  const idle = { lastActivityAt: NOW - 120_000, pendingErrorKey: "OVERLAP" };
  assert.deepEqual(decideHint(state({ ...idle, enabled: false }), NOW, config), { kind: "none", reason: "disabled" });
  // And no timer is scheduled at all.
  assert.equal(nextHintDelay(state({ ...idle, enabled: false }), NOW, config), null);
});

test("inactivity fires exactly at the threshold, not before", () => {
  assert.equal(decideHint(state({ lastActivityAt: NOW - 44_999 }), NOW, config).kind, "none");
  assert.equal(decideHint(state({ lastActivityAt: NOW - 45_000 }), NOW, config).kind, "inactivity_hint");
});

test("inactivity detection pauses while the page is hidden or a response is loading", () => {
  const idle = { lastActivityAt: NOW - 90_000 };
  assert.deepEqual(decideHint(state({ ...idle, pageHidden: true }), NOW, config), { kind: "none", reason: "hidden" });
  assert.deepEqual(decideHint(state({ ...idle, responseLoading: true }), NOW, config), { kind: "none", reason: "loading" });
  // Neither state clears with time, so no timer should be armed.
  assert.equal(nextHintDelay(state({ ...idle, pageHidden: true }), NOW, config), null);
  // Once visible and idle again, it is due immediately.
  assert.equal(decideHint(state(idle), NOW, config).kind, "inactivity_hint");
});

test("a validation failure takes priority over the inactivity timer", () => {
  const decision = decideHint(state({ lastActivityAt: NOW, pendingErrorKey: "NOTICE" }), NOW, config);
  assert.deepEqual(decision, { kind: "error_hint", errorKey: "NOTICE" });
});

test("repeated hints for the same unresolved failure are suppressed", () => {
  const hinted = { pendingErrorKey: "NOTICE", hintedErrorKey: "NOTICE", lastHintAt: NOW - 61_000 };
  assert.deepEqual(decideHint(state(hinted), NOW, config), { kind: "none", reason: "already_hinted" });

  // A different failure is a new problem and earns its own hint.
  const changed = { ...hinted, pendingErrorKey: "BALANCE" };
  assert.deepEqual(decideHint(state(changed), NOW, config), { kind: "error_hint", errorKey: "BALANCE" });

  // Fixing the form clears the error; the inactivity path takes over again.
  const resolved = { ...hinted, pendingErrorKey: null, lastActivityAt: NOW - 50_000 };
  assert.equal(decideHint(state(resolved), NOW, config).kind, "inactivity_hint");
});

test("the cooldown holds off a second automatic hint", () => {
  const justHinted = { lastHintAt: NOW - 59_999, lastActivityAt: NOW - 90_000 };
  assert.deepEqual(decideHint(state(justHinted), NOW, config), { kind: "none", reason: "cooldown" });
  assert.equal(nextHintDelay(state(justHinted), NOW, config), 1);

  const lapsed = { lastHintAt: NOW - 60_000, lastActivityAt: NOW - 90_000 };
  assert.equal(decideHint(state(lapsed), NOW, config).kind, "inactivity_hint");
});

test("an error hint waiting on the cooldown is scheduled for the moment it lapses", () => {
  const pending = { lastHintAt: NOW - 50_000, pendingErrorKey: "OVERLAP", lastActivityAt: NOW };
  assert.equal(nextHintDelay(state(pending), NOW, config), 10_000);
});

test("a fresh session arms one timer for the inactivity threshold", () => {
  assert.equal(nextHintDelay(state(), NOW, config), 45_000);
  assert.equal(nextHintDelay(state({ lastActivityAt: NOW - 20_000 }), NOW, config), 25_000);
  assert.equal(nextHintDelay(state({ lastActivityAt: NOW - 90_000 }), NOW, config), 0);
});

test("thresholds are configurable rather than baked in", () => {
  const fast = { inactivityMs: 5_000, cooldownMs: 1_000 };
  assert.equal(decideHint(state({ lastActivityAt: NOW - 5_000 }), NOW, fast).kind, "inactivity_hint");
  assert.equal(decideHint(state({ lastActivityAt: NOW - 5_000 }), NOW, config).kind, "none");
});
