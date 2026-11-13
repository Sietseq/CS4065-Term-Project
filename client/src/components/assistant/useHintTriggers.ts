/**
 * Arms the automatic hints. All of the decision logic lives in `hintPolicy.ts`; this hook only
 * supplies the clock, the page-visibility state, and the activity signal.
 */
import { useEffect, useRef } from "react";
import { decideHint, errorKey, nextHintDelay, type HintPolicyConfig } from "./hintPolicy";

export interface UseHintTriggersOptions extends HintPolicyConfig {
  /** False outside assisted practice: no listeners, no timers, no hints. */
  enabled: boolean;
  /** True while an assistant response is in flight. */
  responseLoading: boolean;
  /** Stable validation codes from the most recent failed attempt. */
  validationCodes: readonly string[];
  /** Changes whenever the participant does something meaningful. */
  activityKey: string;
  onHint: (trigger: "error_hint" | "inactivity_hint", validationCodes?: string[]) => void;
}

export function useHintTriggers(options: UseHintTriggersOptions): void {
  const { enabled, responseLoading, validationCodes, activityKey, inactivityMs, cooldownMs, onHint } = options;

  const lastActivityAt = useRef(Date.now());
  const lastHintAt = useRef<number | null>(null);
  const hintedErrorKey = useRef<string | null>(null);
  const onHintRef = useRef(onHint);
  onHintRef.current = onHint;

  // Any meaningful interaction resets the idle clock. Nothing about the interaction is recorded
  // here: this is idle detection, not keystroke logging.
  useEffect(() => {
    lastActivityAt.current = Date.now();
  }, [activityKey]);

  useEffect(() => {
    if (!enabled) return;
    const touch = () => {
      lastActivityAt.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "focusin"] as const;
    for (const name of events) document.addEventListener(name, touch, { passive: true });
    return () => {
      for (const name of events) document.removeEventListener(name, touch);
    };
  }, [enabled]);

  const pendingErrorKey = errorKey(validationCodes);

  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;

    const snapshot = () => ({
      enabled,
      pageHidden: document.visibilityState === "hidden",
      responseLoading,
      lastActivityAt: lastActivityAt.current,
      lastHintAt: lastHintAt.current,
      pendingErrorKey,
      hintedErrorKey: hintedErrorKey.current,
    });

    const tick = () => {
      const now = Date.now();
      const state = snapshot();
      const decision = decideHint(state, now, { inactivityMs, cooldownMs });

      if (decision.kind !== "none") {
        lastHintAt.current = now;
        if (decision.kind === "error_hint") {
          hintedErrorKey.current = decision.errorKey;
          onHintRef.current("error_hint", [...validationCodes]);
        } else {
          onHintRef.current("inactivity_hint");
        }
      }

      const delay = nextHintDelay(snapshot(), Date.now(), { inactivityMs, cooldownMs });
      if (delay !== null) timer = window.setTimeout(tick, Math.max(delay, 250));
    };

    // Re-evaluate when the tab comes back, since the idle clock kept running while it was hidden.
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        lastActivityAt.current = Date.now();
        window.clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    tick();

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, responseLoading, pendingErrorKey, inactivityMs, cooldownMs, activityKey, validationCodes]);
}
