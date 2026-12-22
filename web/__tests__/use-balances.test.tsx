import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createBalanceLoader } from "@/lib/balanceLoader";
import { balanceStateFor, useBalances } from "@/lib/useBalances";

const A = { address: "CA", sacId: "S" };
const B = { address: "CB", sacId: "S" };

describe("useBalances", () => {
  it("starts as loading, then reports each balance as it arrives", async () => {
    const loader = createBalanceLoader({ read: async (address) => BigInt(address === "CA" ? 10 : 20) });
    const { result } = renderHook(() => useBalances([A, B], loader));

    expect(balanceStateFor(result.current.states, A)).toEqual({ status: "loading" });
    await waitFor(() => expect(balanceStateFor(result.current.states, A)).toEqual({ status: "ready", value: BigInt(10) }));
    await waitFor(() => expect(balanceStateFor(result.current.states, B)).toEqual({ status: "ready", value: BigInt(20) }));
  });

  it("shows an already-cached balance on the very first render, with no loading flash", async () => {
    const loader = createBalanceLoader({ read: async () => BigInt(5) });
    await loader.load(A.address, A.sacId);

    const { result } = renderHook(() => useBalances([A], loader));

    expect(balanceStateFor(result.current.states, A)).toEqual({ status: "ready", value: BigInt(5) });
  });

  it("reports a failed read as an error for that balance only", async () => {
    const loader = createBalanceLoader({
      read: async (address) => {
        if (address === "CA") throw new Error("balance simulation error: boom");
        return BigInt(1);
      },
    });
    const { result } = renderHook(() => useBalances([A, B], loader));

    await waitFor(() => expect(balanceStateFor(result.current.states, A).status).toBe("error"));
    expect(balanceStateFor(result.current.states, A)).toEqual({ status: "error", message: "Balance not available." });
    await waitFor(() => expect(balanceStateFor(result.current.states, B)).toEqual({ status: "ready", value: BigInt(1) }));
  });

  it("retry() clears the error, shows loading, and loads again", async () => {
    const read = vi.fn<(a: string, s: string) => Promise<bigint>>()
      .mockRejectedValueOnce(new Error("rpc down"))
      .mockResolvedValueOnce(BigInt(42));
    const loader = createBalanceLoader({ read });
    const { result } = renderHook(() => useBalances([A], loader));
    await waitFor(() => expect(balanceStateFor(result.current.states, A).status).toBe("error"));

    act(() => result.current.retry(A));
    expect(balanceStateFor(result.current.states, A)).toEqual({ status: "loading" });

    await waitFor(() => expect(balanceStateFor(result.current.states, A)).toEqual({ status: "ready", value: BigInt(42) }));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("does not re-read when the caller passes a new but equal array on every render", async () => {
    const read = vi.fn(async () => BigInt(1));
    const loader = createBalanceLoader({ read });
    const { result, rerender } = renderHook(() => useBalances([{ ...A }], loader));
    await waitFor(() => expect(balanceStateFor(result.current.states, A).status).toBe("ready"));

    rerender();
    rerender();

    expect(read).toHaveBeenCalledTimes(1);
  });

  it("loads newly added targets without reloading the existing ones", async () => {
    const read = vi.fn(async (address: string) => BigInt(address === "CA" ? 1 : 2));
    const loader = createBalanceLoader({ read });
    const { result, rerender } = renderHook(({ targets }) => useBalances(targets, loader), { initialProps: { targets: [A] } });
    await waitFor(() => expect(balanceStateFor(result.current.states, A).status).toBe("ready"));

    rerender({ targets: [A, B] });

    await waitFor(() => expect(balanceStateFor(result.current.states, B)).toEqual({ status: "ready", value: BigInt(2) }));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("ignores a result that arrives after unmount", async () => {
    let finish: (v: bigint) => void = () => {};
    const loader = createBalanceLoader({ read: () => new Promise<bigint>((resolve) => { finish = resolve; }) });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = renderHook(() => useBalances([A], loader));

    unmount();
    await act(async () => { finish(BigInt(1)); });

    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("handles an empty list of pots", () => {
    const loader = createBalanceLoader({ read: async () => BigInt(1) });
    const { result } = renderHook(() => useBalances([], loader));
    expect(result.current.states).toEqual({});
  });
});
