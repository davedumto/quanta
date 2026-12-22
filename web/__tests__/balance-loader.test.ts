import { describe, expect, it, vi } from "vitest";
import { createBalanceLoader } from "@/lib/balanceLoader";

/** A reader whose calls the test settles by hand, recording peak concurrency. */
function manualReader() {
  const calls: { address: string; sacId: string; resolve: (v: bigint) => void; reject: (e: Error) => void }[] = [];
  let active = 0;
  let peak = 0;
  const read = vi.fn(
    (address: string, sacId: string) =>
      new Promise<bigint>((resolve, reject) => {
        active++;
        peak = Math.max(peak, active);
        calls.push({
          address,
          sacId,
          resolve: (v) => { active--; resolve(v); },
          reject: (e) => { active--; reject(e); },
        });
      }),
  );
  return { read, calls, peak: () => peak };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("balance loader", () => {
  it("returns the value and serves repeat loads from the cache without another read", async () => {
    const read = vi.fn(async () => BigInt(5));
    const loader = createBalanceLoader({ read });

    expect(await loader.load("C1", "S")).toBe(BigInt(5));
    expect(await loader.load("C1", "S")).toBe(BigInt(5));

    expect(read).toHaveBeenCalledTimes(1);
    expect(loader.peek("C1", "S")).toBe(BigInt(5));
  });

  it("treats the same address on a different token contract as a different balance", async () => {
    const read = vi.fn(async (_address: string, sacId: string) => BigInt(sacId === "XLM" ? 1 : 2));
    const loader = createBalanceLoader({ read });

    expect(await loader.load("C1", "XLM")).toBe(BigInt(1));
    expect(await loader.load("C1", "USDC")).toBe(BigInt(2));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("shares one read between concurrent loads of the same balance", async () => {
    const { read, calls } = manualReader();
    const loader = createBalanceLoader({ read });

    const a = loader.load("C1", "S");
    const b = loader.load("C1", "S");
    await tick();
    expect(read).toHaveBeenCalledTimes(1);

    calls[0].resolve(BigInt(9));
    expect(await Promise.all([a, b])).toEqual([BigInt(9), BigInt(9)]);
  });

  it("never runs more than `concurrency` reads at once and starts queued ones as slots free up", async () => {
    const { read, calls, peak } = manualReader();
    const loader = createBalanceLoader({ read, concurrency: 2 });

    const loads = ["A", "B", "C", "D", "E"].map((address) => loader.load(address, "S"));
    await tick();
    expect(calls.map((c) => c.address)).toEqual(["A", "B"]);

    calls[0].resolve(BigInt(1));
    await tick();
    expect(calls.map((c) => c.address)).toEqual(["A", "B", "C"]);

    calls[1].resolve(BigInt(2));
    calls[2].resolve(BigInt(3));
    await tick();
    calls[3].resolve(BigInt(4));
    calls[4].resolve(BigInt(5));

    expect(await Promise.all(loads)).toEqual([1, 2, 3, 4, 5].map(BigInt));
    expect(peak()).toBe(2);
  });

  it("keeps the queue moving when a read fails", async () => {
    const { read, calls } = manualReader();
    const loader = createBalanceLoader({ read, concurrency: 1 });

    const first = loader.load("A", "S").catch((e: Error) => e);
    const second = loader.load("B", "S");
    await tick();
    calls[0].reject(new Error("rpc down"));
    await tick();
    calls[1].resolve(BigInt(7));

    expect(((await first) as Error).message).toBe("rpc down");
    expect(await second).toBe(BigInt(7));
  });

  it("does not cache failures: the next load tries again", async () => {
    const read = vi.fn<(a: string, s: string) => Promise<bigint>>()
      .mockRejectedValueOnce(new Error("rpc down"))
      .mockResolvedValueOnce(BigInt(3));
    const loader = createBalanceLoader({ read });

    await expect(loader.load("C1", "S")).rejects.toThrow("rpc down");
    expect(loader.peek("C1", "S")).toBeUndefined();
    expect(await loader.load("C1", "S")).toBe(BigInt(3));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("re-reads once the cached value is older than the ttl, but not before", async () => {
    let clock = 1_000;
    const read = vi.fn(async () => BigInt(clock));
    const loader = createBalanceLoader({ read, ttlMs: 30_000, now: () => clock });

    await loader.load("C1", "S");
    clock += 29_999;
    expect(loader.peek("C1", "S")).toBe(BigInt(1_000));
    await loader.load("C1", "S");
    expect(read).toHaveBeenCalledTimes(1);

    clock += 1;
    expect(loader.peek("C1", "S")).toBeUndefined();
    expect(await loader.load("C1", "S")).toBe(BigInt(31_000));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("invalidate() forces a fresh read for that balance only", async () => {
    const read = vi.fn(async () => BigInt(1));
    const loader = createBalanceLoader({ read });
    await loader.load("C1", "S");
    await loader.load("C2", "S");

    loader.invalidate("C1", "S");

    expect(loader.peek("C1", "S")).toBeUndefined();
    expect(loader.peek("C2", "S")).toBe(BigInt(1));
    await loader.load("C1", "S");
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("invalidateAll() clears every cached balance", async () => {
    const loader = createBalanceLoader({ read: async () => BigInt(1) });
    await loader.load("C1", "S");
    await loader.load("C2", "S");

    loader.invalidateAll();

    expect(loader.peek("C1", "S")).toBeUndefined();
    expect(loader.peek("C2", "S")).toBeUndefined();
  });

  it("does not let a read that started before an invalidation repopulate the cache with its old value", async () => {
    const { read, calls } = manualReader();
    const loader = createBalanceLoader({ read });

    const stale = loader.load("C1", "S");
    await tick();
    loader.invalidate("C1", "S"); // e.g. a payment just changed the balance

    const fresh = loader.load("C1", "S");
    await tick();
    expect(read).toHaveBeenCalledTimes(2); // not deduped onto the stale read

    calls[1].resolve(BigInt(200));
    calls[0].resolve(BigInt(100)); // the old read lands last
    await Promise.all([stale, fresh]);

    expect(loader.peek("C1", "S")).toBe(BigInt(200));
  });

  it("does not let a read that started before invalidateAll repopulate the cache", async () => {
    const { read, calls } = manualReader();
    const loader = createBalanceLoader({ read });

    const stale = loader.load("C1", "S");
    await tick();
    loader.invalidateAll();
    calls[0].resolve(BigInt(100));
    await stale;

    expect(loader.peek("C1", "S")).toBeUndefined();
  });
});
