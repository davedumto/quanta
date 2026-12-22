import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVisiblePolling } from "@/lib/useVisiblePolling";
import { usePrefersReducedMotion } from "@/components/usePrefersReducedMotion";

function setVisibility(state: string) {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
}

describe("visible-tab polling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility("visible");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("polls every interval while visible, pauses while hidden, and resumes on return", () => {
    const callback = vi.fn();
    renderHook(() => useVisiblePolling(callback, 12000));

    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    setVisibility("hidden");
    act(() => {
      vi.advanceTimersByTime(36000);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(callback).toHaveBeenCalledTimes(2);

    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it("does not poll at all when disabled", () => {
    const callback = vi.fn();
    renderHook(() => useVisiblePolling(callback, 12000, false));
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(callback).not.toHaveBeenCalled();
  });
});

describe("visible-tab polling: overlap, backoff and manual refresh", () => {
  const INTERVAL = 12000;

  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility("visible");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  /** A callback whose promise the test settles by hand. */
  function deferredCallback() {
    const settlers: { resolve: () => void; reject: (e: Error) => void }[] = [];
    const callback = vi.fn(
      () => new Promise<void>((resolve, reject) => { settlers.push({ resolve, reject }); }),
    );
    return { callback, settle: (i: number) => settlers[i].resolve(), fail: (i: number) => settlers[i].reject(new Error("rpc down")) };
  }

  it("skips ticks while the previous run is still in flight, then resumes one interval after it finishes", async () => {
    const { callback, settle } = deferredCallback();
    renderHook(() => useVisiblePolling(callback, INTERVAL));

    await advance(INTERVAL);
    expect(callback).toHaveBeenCalledTimes(1);

    // A slow RPC: three more intervals pass and nothing overlaps.
    await advance(INTERVAL * 3);
    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => { settle(0); });
    await advance(INTERVAL - 1);
    expect(callback).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("does not start a second run when the tab becomes visible while one is in flight", async () => {
    const { callback } = deferredCallback();
    renderHook(() => useVisiblePolling(callback, INTERVAL));
    await advance(INTERVAL);

    setVisibility("visible");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("doubles the wait after each failure, caps it, and returns to the normal interval after a success", async () => {
    const outcomes: ("fail" | "ok")[] = ["fail", "fail", "fail", "fail", "fail", "fail", "ok", "ok"];
    const callback = vi.fn(async () => {
      if (outcomes.shift() === "fail") throw new Error("rpc down");
    });
    renderHook(() => useVisiblePolling(callback, INTERVAL));

    await advance(INTERVAL); // run 1 fails -> next wait 24s
    expect(callback).toHaveBeenCalledTimes(1);
    await advance(24000 - 1);
    expect(callback).toHaveBeenCalledTimes(1);
    await advance(1); // run 2 fails -> next wait 48s
    expect(callback).toHaveBeenCalledTimes(2);
    await advance(48000); // run 3 fails -> capped at 60s, not 96s
    expect(callback).toHaveBeenCalledTimes(3);
    await advance(60000 - 1);
    expect(callback).toHaveBeenCalledTimes(3);
    await advance(1); // run 4 fails -> still 60s
    expect(callback).toHaveBeenCalledTimes(4);
    await advance(60000); // run 5 fails
    await advance(60000); // run 6 fails
    await advance(60000); // run 7 succeeds -> back to 12s
    expect(callback).toHaveBeenCalledTimes(7);
    await advance(INTERVAL);
    expect(callback).toHaveBeenCalledTimes(8);
  });

  it("treats a synchronous throw as a failure instead of stopping the polling", async () => {
    const callback = vi.fn(() => { throw new Error("boom"); });
    renderHook(() => useVisiblePolling(callback, INTERVAL));

    await advance(INTERVAL);
    expect(callback).toHaveBeenCalledTimes(1);
    await advance(24000);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("never waits less than the requested interval, even when the cap is lower", async () => {
    const callback = vi.fn(async () => { throw new Error("down"); });
    renderHook(() => useVisiblePolling(callback, INTERVAL, true, { maxBackoffMs: 1000 }));

    await advance(INTERVAL);
    await advance(INTERVAL - 1);
    expect(callback).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("refresh() runs the callback now and restarts the interval from that moment", async () => {
    const callback = vi.fn(async () => {});
    const { result } = renderHook(() => useVisiblePolling(callback, INTERVAL));
    await advance(5000);

    await act(async () => { result.current.refresh(); });
    expect(callback).toHaveBeenCalledTimes(1);

    await advance(INTERVAL - 1); // the old 12s tick (7s from now) must not have fired
    expect(callback).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("refresh() during an in-flight run queues exactly one re-run, so the data cannot predate the action", async () => {
    const { callback, settle } = deferredCallback();
    const { result } = renderHook(() => useVisiblePolling(callback, INTERVAL));
    await advance(INTERVAL);
    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => { result.current.refresh(); result.current.refresh(); });
    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => { settle(0); });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("refresh() does nothing while disabled", async () => {
    const callback = vi.fn();
    const { result } = renderHook(() => useVisiblePolling(callback, INTERVAL, false));
    await act(async () => { result.current.refresh(); });
    expect(callback).not.toHaveBeenCalled();
  });

  it("starts polling when enabled flips on, and always calls the latest callback", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ cb, on }) => useVisiblePolling(cb, INTERVAL, on), {
      initialProps: { cb: first, on: false },
    });
    await advance(INTERVAL * 2);
    expect(first).not.toHaveBeenCalled();

    rerender({ cb: first, on: true });
    rerender({ cb: second, on: true });
    await advance(INTERVAL);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("stops completely on unmount, including a run that finishes afterwards", async () => {
    const { callback, settle } = deferredCallback();
    const { unmount } = renderHook(() => useVisiblePolling(callback, INTERVAL));
    await advance(INTERVAL);
    expect(callback).toHaveBeenCalledTimes(1);

    unmount();
    await act(async () => { settle(0); });
    await advance(INTERVAL * 5);

    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("reduced motion preference", () => {
  beforeEach(() => {
    setVisibility("visible");
  });

  it("reports reduced motion when the media query matches", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(true);
    vi.unstubAllGlobals();
  });

  it("reports no preference when the media query does not match", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
    vi.unstubAllGlobals();
  });
});
