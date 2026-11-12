/**
 * When an automatic hint may fire.
 *
 * Deliberately a pure module with no imports and no timers: every decision is a function of state
 * and an explicit `now`, so the thresholds, the cooldown, and the suppression rules can be tested
 * directly instead of through `setTimeout`. `useHintTriggers` is a thin React wrapper over this.
 */

export interface HintPolicyConfig {
  /** Idle milliseconds before an inactivity hint may fire. */
  inactivityMs: number;
  /** Minimum milliseconds between two automatic hints. */
  cooldownMs: number;
}

export interface HintPolicyState {
  /** False outside assisted practice. Disables every automatic hint and timer. */
  enabled: boolean;
  /** True while the tab is hidden: the participant is not looking at the portal. */
  pageHidden: boolean;
  /** True while an assistant response is in flight. */
  responseLoading: boolean;
  /** Timestamp of the last meaningful interaction. */
  lastActivityAt: number;
  /** Timestamp of the last automatic hint, or null when none has fired. */
  lastHintAt: number | null;
  /** Fingerprint of the current unresolved validation failure, or null when there is none. */
  pendingErrorKey: string | null;
  /** Fingerprint of the failure a hint has already been given for. */
  hintedErrorKey: string | null;
}

export type HintDecision =
  | { kind: "error_hint"; errorKey: string }
  | { kind: "inactivity_hint" }
  | { kind: "none"; reason: "disabled" | "loading" | "hidden" | "cooldown" | "waiting" | "already_hinted" };

/**
 * A stable fingerprint for a validation failure. Order-independent, so the same set of codes is
 * recognised as the same unresolved problem however the server reports it.
 */
export function errorKey(codes: readonly string[]): string | null {
  if (codes.length === 0) return null;
  return [...codes].sort().join("+");
}

/** Whether an automatic hint may fire right now, and which kind. */
export function decideHint(
  state: HintPolicyState,
  now: number,
  config: HintPolicyConfig,
): HintDecision {
  // Assistance exists only in assisted practice; no timers run anywhere else.
  if (!state.enabled) return { kind: "none", reason: "disabled" };
  // Inactivity detection pauses while a response is loading or the page is hidden.
  if (state.responseLoading) return { kind: "none", reason: "loading" };
  if (state.pageHidden) return { kind: "none", reason: "hidden" };

  const sinceHint = state.lastHintAt === null ? Infinity : now - state.lastHintAt;
  if (sinceHint < config.cooldownMs) return { kind: "none", reason: "cooldown" };

  if (state.pendingErrorKey !== null) {
    // One hint per unresolved failure: repeats for the same codes are suppressed until it changes.
    if (state.pendingErrorKey !== state.hintedErrorKey) {
      return { kind: "error_hint", errorKey: state.pendingErrorKey };
    }
    return { kind: "none", reason: "already_hinted" };
  }

  if (now - state.lastActivityAt >= config.inactivityMs) return { kind: "inactivity_hint" };
  return { kind: "none", reason: "waiting" };
}

/**
 * Milliseconds until the decision could next change, for scheduling a single timer, or null when
 * nothing is pending and no timer is needed.
 */
export function nextHintDelay(
  state: HintPolicyState,
  now: number,
  config: HintPolicyConfig,
): number | null {
  const decision = decideHint(state, now, config);
  if (decision.kind !== "none") return 0;

  switch (decision.reason) {
    case "disabled":
    case "loading":
    case "hidden":
    case "already_hinted":
      // These clear through an event, not the passage of time.
      return null;
    case "cooldown": {
      const remaining = config.cooldownMs - (now - (state.lastHintAt ?? now));
      // After the cooldown lapses an error hint is due immediately; otherwise wait for idle.
      if (state.pendingErrorKey !== null && state.pendingErrorKey !== state.hintedErrorKey) {
        return Math.max(0, remaining);
      }
      const untilIdle = config.inactivityMs - (now - state.lastActivityAt);
      return Math.max(0, remaining, untilIdle);
    }
    case "waiting":
      return Math.max(0, config.inactivityMs - (now - state.lastActivityAt));
  }
}
