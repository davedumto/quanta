"use client";

import { useCallback, useEffect, useRef } from "react";

const DEFAULT_MAX_BACKOFF_MS = 60_000;
// 2 ** 10 is already far beyond any sensible cap; stops the counter growing forever.
const MAX_TRACKED_FAILURES = 10;

export type VisiblePollingOptions = {
  /** Longest wait between runs while the callback keeps failing. Default 60s. Never below `intervalMs`. */
  maxBackoffMs?: number;
};

type Callback = () => void | Promise<void>;

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === "function";
}

/**
 * Runs `callback` every `intervalMs` while the tab is visible and `enabled`.
 *
 * - **No overlap.** A tick is skipped while the previous run (a returned
 *   promise) is still in flight, so a slow RPC cannot stack up requests or let
 *   an older response overwrite a newer one. The next run is scheduled
 *   `intervalMs` after the previous one finishes.
 * - **Backoff.** If the callback throws or its promise rejects, the wait
 *   doubles each time (capped by `maxBackoffMs`) and returns to `intervalMs`
 *   after the next success. A callback that swallows its own errors never
 *   backs off, so let failures propagate if you want that.
 * - **Pauses when hidden**, and runs immediately when the tab becomes visible.
 * - **`refresh()`** runs the callback now and restarts the interval. Call it
 *   after a user action. If a run is already in flight it queues exactly one
 *   re-run for when that finishes, because the in-flight read may predate the
 *   action.
 */
export function useVisiblePolling(
  callback: Callback,
  intervalMs: number,
  enabled = true,
  options: VisiblePollingOptions = {},
): { refresh: () => void } {
  const callbackRef = useRef(callback);
  const refreshRef = useRef<() => void>(() => {});
  const maxBackoffMs = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) {
      refreshRef.current = () => {};
      return;
    }

    let stopped = false;
    let inFlight = false;
    let rerunQueued = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      clearTimeout(timer);
      if (stopped) return;
      const wait = Math.max(intervalMs, Math.min(maxBackoffMs, intervalMs * 2 ** failures));
      timer = setTimeout(tick, wait);
    };

    const settle = (ok: boolean) => {
      failures = ok ? 0 : Math.min(failures + 1, MAX_TRACKED_FAILURES);
    };

    const finish = () => {
      inFlight = false;
      if (stopped) return;
      if (rerunQueued) {
        rerunQueued = false;
        attempt();
      } else {
        schedule();
      }
    };

    const attempt = () => {
      if (stopped || inFlight) return;
      let result: void | Promise<void>;
      try {
        result = callbackRef.current();
      } catch {
        settle(false);
        schedule();
        return;
      }
      if (isPromiseLike(result)) {
        inFlight = true;
        result.then(
          () => settle(true),
          () => settle(false),
        ).then(finish);
      } else {
        settle(true);
        schedule();
      }
    };

    function tick() {
      // Hidden: stay paused. onVisibilityChange restarts polling on return.
      if (document.visibilityState === "visible") attempt();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      // If a run is in flight it will schedule the next one when it finishes.
      attempt();
    };

    refreshRef.current = () => {
      if (stopped) return;
      if (inFlight) {
        rerunQueued = true;
        return;
      }
      clearTimeout(timer);
      attempt();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    schedule();

    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      refreshRef.current = () => {};
    };
  }, [enabled, intervalMs, maxBackoffMs]);

  const refresh = useCallback(() => refreshRef.current(), []);
  return { refresh };
}
