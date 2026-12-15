import { describe, expect, it } from "vitest";
import { buildSpendPayload, bytesToHex, hexToBytes, signEd25519Seed } from "@/lib/payload";

// Fixture generated from scripts/demo.mjs + tools/sign.mjs buildPayload/signEd25519:
// vault=CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7
// (previous demo contract: CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX)
// op=0, amount=BigInt(150000000), token=XLM SAC, recipient=owner(GBCT6UR2W6HXNV4LZHHLYVBV6HUMYOJ2VDVBW6S5BOKETM46DEIPRGLA)
// nonce=1, expiry=1800000000
const FIXTURE = {
  vault: "CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7",
  token: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  recipient: "GBCT6UR2W6HXNV4LZHHLYVBV6HUMYOJ2VDVBW6S5BOKETM46DEIPRGLA",
  amount: BigInt(150000000),
  nonce: BigInt(1),
  expiry: BigInt(1800000000),
  opsSeedHex: "6333c9b41bf6254ffc22b0a3022273564d88d206c1f25a78ab047abdde5bd7d2",
  payloadHex: "011211f12491f87cb9f50a806e889a3b4dce9d84c7e632022988369faa8223247901d7928b72c2703ccfeaf7eb9ff4ef4d504a55a8b979fc9b450ea2c842b4d1ce6102453f523ab78f76d78bc9cebc5435f1e8cc393aa8ea1b7a5d0b9449b39e1910f8000000000000000000000000000000000000000008f0d1800000000000000001000000006b49d200",
  sigHex: "4612d723bce172d587db39cefb33e5d87668e79c136b7416c514801d9cf48835b00bbde638b539fe63179a271b9bf7236e5966c05f6b5d0c82b5c746ce4a660b",
};

describe("spend payload", () => {
  it("matches demo script payload bytes", () => {
    const payload = buildSpendPayload(FIXTURE.vault, BigInt(0), FIXTURE.amount, FIXTURE.token, FIXTURE.recipient, FIXTURE.nonce, FIXTURE.expiry);
    expect(payload.length).toBe(139);
    expect(bytesToHex(payload)).toBe(FIXTURE.payloadHex);
  });

  it("matches demo script ed25519 signature for the payload", () => {
    const payload = buildSpendPayload(FIXTURE.vault, BigInt(0), FIXTURE.amount, FIXTURE.token, FIXTURE.recipient, FIXTURE.nonce, FIXTURE.expiry);
    const sig = signEd25519Seed(hexToBytes(FIXTURE.opsSeedHex), payload);
    expect(sig.length).toBe(64);
    expect(bytesToHex(sig)).toBe(FIXTURE.sigHex);
  });
});
