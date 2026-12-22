import { describe, expect, it } from "vitest";
import { SCHOOL_FEES_UNITS } from "@/lib/amounts";
import { nextStepText } from "@/lib/potSummary";

describe("nextStepText", () => {
  it("says it is checking while the balance is still loading", () => {
    expect(nextStepText({ status: "loading" })).toBe("Checking the balance…");
  });

  it("says the check failed, instead of 'checking' forever, when the balance could not be read", () => {
    expect(nextStepText({ status: "error", message: "rpc down" })).toBe("Could not check the balance.");
  });

  it("asks to add money for an empty pot", () => {
    expect(nextStepText({ status: "ready", value: BigInt(0) })).toBe("Add money to get started.");
  });

  it("treats a negative value the same as empty rather than ready", () => {
    expect(nextStepText({ status: "ready", value: BigInt(-1) })).toBe("Add money to get started.");
  });

  it("asks to add money when there is some, but less than one school-fee payment", () => {
    expect(nextStepText({ status: "ready", value: BigInt(1) })).toBe("Add money before the next school-fee payment.");
    expect(nextStepText({ status: "ready", value: SCHOOL_FEES_UNITS - BigInt(1) })).toBe(
      "Add money before the next school-fee payment.",
    );
  });

  it("is ready at exactly one school-fee payment and above", () => {
    expect(nextStepText({ status: "ready", value: SCHOOL_FEES_UNITS })).toBe("Ready to pay school fees.");
    expect(nextStepText({ status: "ready", value: SCHOOL_FEES_UNITS * BigInt(10) })).toBe("Ready to pay school fees.");
  });
});
