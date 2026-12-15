import { describe, expect, it, vi } from "vitest";
import { pollBalanceValue } from "@/lib/balanceRetry";

const noSleep = async () => {};

describe("balance retry after a confirmed payment", () => {
  it("returns on the first read when it already matches the expected value", async () => {
    const read = vi.fn(async () => BigInt(50000000));
    const onRead = vi.fn();
    await expect(pollBalanceValue(read, BigInt(50000000), { sleep: noSleep, onRead })).resolves.toBe(BigInt(50000000));
    expect(read).toHaveBeenCalledTimes(1);
    expect(onRead).toHaveBeenCalledWith(BigInt(50000000));
  });

  it("retries stale reads until the balance catches up", async () => {
    const values = [BigInt(200000000), BigInt(200000000), BigInt(50000000)];
    const read = vi.fn(async () => values.shift() ?? BigInt(50000000));
    const seen: bigint[] = [];
    const result = await pollBalanceValue(read, BigInt(50000000), {
      sleep: noSleep,
      onRead: (v) => seen.push(v),
    });
    expect(result).toBe(BigInt(50000000));
    expect(read).toHaveBeenCalledTimes(3);
    expect(seen).toEqual([BigInt(200000000), BigInt(200000000), BigInt(50000000)]);
  });

  it("reads only once when no expected value is known", async () => {
    const read = vi.fn(async () => BigInt(123));
    await expect(pollBalanceValue(read, null, { sleep: noSleep })).resolves.toBe(BigInt(123));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("returns the last read after the attempts run out", async () => {
    const read = vi.fn(async () => BigInt(200000000));
    await expect(pollBalanceValue(read, BigInt(50000000), { attempts: 3, sleep: noSleep })).resolves.toBe(
      BigInt(200000000),
    );
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("keeps retrying through read errors and throws only if every read fails", async () => {
    const flaky = vi
      .fn()
      .mockRejectedValueOnce(new Error("RPC timeout"))
      .mockResolvedValue(BigInt(50000000));
    await expect(pollBalanceValue(flaky, BigInt(50000000), { sleep: noSleep })).resolves.toBe(BigInt(50000000));

    const down = vi.fn(async () => {
      throw new Error("RPC down");
    });
    await expect(pollBalanceValue(down, BigInt(1), { attempts: 2, sleep: noSleep })).rejects.toThrow("RPC down");
    expect(down).toHaveBeenCalledTimes(2);
  });
});
