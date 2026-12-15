"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `callback` every `intervalMs` while the tab is visible. Polling
 * pauses when the tab is hidden and resumes (with an immediate run) when
 * it becomes visible again.
 */
export function useVisiblePolling(callback: () => void | Promise<void>, intervalMs: number, enabled = true): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const run = () => {
      if (document.visibilityState === "visible") void callbackRef.current();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") run();
    };
    timer = setInterval(run, intervalMs);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}
