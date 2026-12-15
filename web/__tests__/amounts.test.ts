import { describe, expect, it } from "vitest";
import { baseUnitLabel, formatAmount, formatUnits } from "@/lib/amounts";

describe("token amount formatting", () => {
  it("formats 7-decimal base units without floating point", () => {
    expect(formatUnits(BigInt(0))).toBe("0");
    expect(formatUnits(BigInt(1))).toBe("0.0000001");
    expect(formatUnits(BigInt(10_000_000))).toBe("1");
    expect(formatUnits(BigInt(12_345_678))).toBe("1.2345678");
    expect(formatUnits(BigInt(15_000_000))).toBe("1.5");
    expect(formatUnits(BigInt(150_000_000))).toBe("15");
    expect(formatUnits(BigInt(200_000_000))).toBe("20");
    expect(formatUnits(BigInt(99_999_999))).toBe("9.9999999");
  });

  it("keeps precision for values beyond Number.MAX_SAFE_INTEGER", () => {
    expect(formatUnits(BigInt("1234567890123456789"))).toBe("123456789012.3456789");
  });

  it("supports other decimal counts and negative values", () => {
    expect(formatUnits(BigInt(123456), 2)).toBe("1234.56");
    expect(formatUnits(BigInt(-15_000_000))).toBe("-1.5");
  });

  it("rejects invalid decimals", () => {
    expect(() => formatUnits(BigInt(1), -1)).toThrow(/decimals/);
    expect(() => formatUnits(BigInt(1), 1.5)).toThrow(/decimals/);
  });

  it("adds the token symbol and names the base unit", () => {
    expect(formatAmount(BigInt(20_000_000), "USDC")).toBe("2 USDC");
    expect(formatAmount(BigInt(150_000_000), "XLM")).toBe("15 XLM");
    expect(formatAmount(BigInt(150_000_000), null)).toBe("15 token units");
    expect(baseUnitLabel("XLM")).toBe("stroops");
    expect(baseUnitLabel("USDC")).toBe("base units");
  });
});
