"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `callback` every `intervalMs` while the tab is visible. Polling
 * pauses when the tab is hidden and resumes (with an immediate run) when
 * it becomes visible again.
 */
export function useVisiblePolling(callback: () => void | Promise<void>, intervalMs: number, enabled = true): void {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      if (document.visibilityState === "visible") void callbackRef.current();
    };
    const timer = setInterval(run, intervalMs);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}
