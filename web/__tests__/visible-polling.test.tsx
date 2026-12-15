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
