import { describe, expect, it } from "vitest";
import { buildSpendPayload, bytesToHex, hexToBytes, signEd25519Seed } from "@/lib/payload";

// Fixture generated from scripts/demo.mjs + tools/sign.mjs buildPayload/signEd25519:
// vault=CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX
// op=0, amount=BigInt(150000000), token=XLM SAC, recipient=owner(GBCT6UR2W6HXNV4LZHHLYVBV6HUMYOJ2VDVBW6S5BOKETM46DEIPRGLA)
// nonce=1, expiry=1800000000
const FIXTURE = {
  vault: "CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX",
  token: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  recipient: "GBCT6UR2W6HXNV4LZHHLYVBV6HUMYOJ2VDVBW6S5BOKETM46DEIPRGLA",
  amount: BigInt(150000000),
  nonce: BigInt(1),
  expiry: BigInt(1800000000),
  opsSeedHex: "6333c9b41bf6254ffc22b0a3022273564d88d206c1f25a78ab047abdde5bd7d2",
  payloadHex: "01b875116ecf8b9ba545507022f5a5fdf3fe0d0031b4abccaa91c78eca6a3d104c01d7928b72c2703ccfeaf7eb9ff4ef4d504a55a8b979fc9b450ea2c842b4d1ce6102453f523ab78f76d78bc9cebc5435f1e8cc393aa8ea1b7a5d0b9449b39e1910f8000000000000000000000000000000000000000008f0d1800000000000000001000000006b49d200",
  sigHex: "c252f92a3c926ee4fc1e9ac47eaa64f0aacff83fb5d5af9fd94dc0335cc84ed88aaf9e334415d1137071487434b29259f5be798d7c50820769399f8039c01103",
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
