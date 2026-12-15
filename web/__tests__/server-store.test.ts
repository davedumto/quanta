// @vitest-environment node
import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runMigration } from "@/lib/server/db";
import { Keypair } from "@stellar/stellar-sdk";
import { approveSigningMessage, inviteSigningMessage, pendingSigningMessage } from "@/lib/inviteMessage";
import {
  acceptInvite,
  approvePendingPayment,
  createPendingPayment,
  createSignedInvite,
  executePendingPayment,
  getPotDetails,
  insertInvite,
  insertPayment,
  upsertPot,
  type PaymentRow,
} from "@/lib/server/store";
import { generateInviteToken, hashInviteToken, inviteStatus } from "@/lib/server/invite";
import { verifyPaymentOnHorizon, HorizonVerificationError } from "@/lib/server/horizon";
import { xdr, nativeToScVal, Address } from "@stellar/stellar-sdk";

const POT = {
  pot_id: "CDA6BJFF4VCCINVDPTZM7TBPPN7JS3APY4CVIPU2JZCGFTZKOX5X2SYZ",
  name: "School fees",
  token: "USDC" as const,
  token_sac_id: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  created_at: "2026-12-15T22:00:00.000Z",
  owner_public_key: "GA5O3WVZJSKKLJJ2K32E4UA4VCT5A7QIMLKH4WP4L6IKUEUVFDY4HCAM",
};
const GUARDIAN = "GD2PWXR6WKZJIFQ5SWOCP4SFDHTAEAK3THC7H75IY6MDEVCNVIOBNOV7";

async function freshClient() {
  const client = createClient({ url: ":memory:" });
  await runMigration(client);
  return client;
}

describe("invite tokens", () => {
  it("hashes tokens deterministically with SHA-256 and generates distinct tokens", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a).not.toBe(b);
    expect(hashInviteToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken(a)).toBe(hashInviteToken(a));
    expect(hashInviteToken(a)).not.toBe(a);
  });

  it("reports waiting, joined and expired states", () => {
    const now = new Date("2026-12-15T12:00:00.000Z");
    expect(inviteStatus({ used_at: null, expires_at: "2026-12-16T12:00:00.000Z" }, now)).toBe("waiting");
    expect(inviteStatus({ used_at: "2026-12-15T13:00:00.000Z", expires_at: "2026-12-16T12:00:00.000Z" }, now)).toBe("joined");
    expect(inviteStatus({ used_at: null, expires_at: "2026-12-14T12:00:00.000Z" }, now)).toBe("expired");
  });
});

describe("store", () => {
  let client: Awaited<ReturnType<typeof freshClient>>;
  beforeEach(async () => {
    client = await freshClient();
  });

  it("upserts a pot idempotently", async () => {
    const first = await upsertPot(client, POT);
    const second = await upsertPot(client, { ...POT, name: "Renamed" });
    expect(second.pot_id).toBe(POT.pot_id);
    expect(second.name).toBe(POT.name); // first write wins
    expect(first.pot_id).toBe(second.pot_id);
  });

  it("accepts an invite once, then rejects reuse and expired tokens", async () => {
    await upsertPot(client, POT);
    const token = generateInviteToken();
    await insertInvite(client, {
      tokenHash: hashInviteToken(token),
      potId: POT.pot_id,
      role: "guardian",
      createdAt: "2026-12-15T12:00:00.000Z",
      expiresAt: "2026-12-22T12:00:00.000Z",
    });

    const ok = await acceptInvite(client, {
      tokenHash: hashInviteToken(token),
      publicKey: GUARDIAN,
      displayName: "Ada",
      now: new Date("2026-12-15T13:00:00.000Z"),
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.member.display_name).toBe("Ada");
      expect(ok.member.role).toBe("guardian");
    }

    const reuse = await acceptInvite(client, {
      tokenHash: hashInviteToken(token),
      publicKey: GUARDIAN,
      displayName: "Ada Again",
      now: new Date("2026-12-15T14:00:00.000Z"),
    });
    expect(reuse).toEqual({ ok: false, reason: "already_used" });

    const expiredToken = generateInviteToken();
    await insertInvite(client, {
      tokenHash: hashInviteToken(expiredToken),
      potId: POT.pot_id,
      role: "guardian",
      createdAt: "2026-12-01T12:00:00.000Z",
      expiresAt: "2026-12-08T12:00:00.000Z",
    });
    const expired = await acceptInvite(client, {
      tokenHash: hashInviteToken(expiredToken),
      publicKey: GUARDIAN,
      displayName: "Late",
      now: new Date("2026-12-15T14:00:00.000Z"),
    });
    expect(expired).toEqual({ ok: false, reason: "expired" });

    const missing = await acceptInvite(client, {
      tokenHash: hashInviteToken("nope"),
      publicKey: GUARDIAN,
      displayName: "Nobody",
    });
    expect(missing).toEqual({ ok: false, reason: "not_found" });
  });

  it("inserts a payment idempotently on tx_hash", async () => {
    await upsertPot(client, POT);
    const payment: PaymentRow = {
      tx_hash: "a".repeat(64),
      pot_id: POT.pot_id,
      kind: "spend",
      amount_units: "150000000",
      token: "USDC",
      from_address: POT.owner_public_key,
      to_address: GUARDIAN,
      purpose: "School fees",
      funded_by_name: "David",
      ledger: 6269286,
      confirmed_at: "2026-12-15T22:28:00.000Z",
    };
    const first = await insertPayment(client, payment);
    const second = await insertPayment(client, { ...payment, purpose: "Changed" });
    expect(first.inserted).toBe(true);
    expect(second.inserted).toBe(false);
    expect(second.row.purpose).toBe("School fees");

    const details = await getPotDetails(client, POT.pot_id);
    expect(details?.payments).toHaveLength(1);
    expect(details?.pot.name).toBe("School fees");
  });
});

function scvalB64(value: xdr.ScVal): string {
  return value.toXDR("base64");
}

function fakeFetch(tx: unknown, ops: unknown[]) {
  return vi.fn(async (url: string) => {
    const body = url.includes("/operations") ? { _embedded: { records: ops } } : tx;
    return { ok: true, status: 200, json: async () => body };
  });
}

describe("signed invite creation with stored nonces", () => {
  it("refuses a replayed signed request (same nonce) and accepts a fresh nonce", async () => {
    const client = await freshClient();
    const owner = Keypair.random();
    await upsertPot(client, { ...POT, owner_public_key: owner.publicKey() });

    const now = new Date("2026-12-15T12:00:00.000Z");
    const timestamp = now.getTime();
    const sign = (nonce: string) =>
      Buffer.from(owner.sign(Buffer.from(inviteSigningMessage(POT.pot_id, nonce, timestamp), "utf8"))).toString("base64");

    const first = await createSignedInvite(client, {
      potId: POT.pot_id,
      nonce: "nonce-1",
      timestamp,
      signatureBase64: sign("nonce-1"),
      role: "guardian",
      tokenHash: hashInviteToken("token-one"),
      now,
    });
    expect(first.ok).toBe(true);

    const replay = await createSignedInvite(client, {
      potId: POT.pot_id,
      nonce: "nonce-1",
      timestamp,
      signatureBase64: sign("nonce-1"),
      role: "guardian",
      tokenHash: hashInviteToken("token-two"),
      now,
    });
    expect(replay).toEqual({ ok: false, reason: "nonce_reused" });

    const fresh = await createSignedInvite(client, {
      potId: POT.pot_id,
      nonce: "nonce-2",
      timestamp,
      signatureBase64: sign("nonce-2"),
      role: "guardian",
      tokenHash: hashInviteToken("token-three"),
      now,
    });
    expect(fresh.ok).toBe(true);

    const badSig = await createSignedInvite(client, {
      potId: POT.pot_id,
      nonce: "nonce-3",
      timestamp,
      signatureBase64: Buffer.from(new Uint8Array(64)).toString("base64"),
      role: "guardian",
      tokenHash: hashInviteToken("token-four"),
      now,
    });
    expect(badSig).toEqual({ ok: false, reason: "bad_signature" });
  });
});

describe("pending approvals for over-limit spends", () => {
  it("creates, approves once by the guardian, and executes only with a recorded payment", async () => {
    const client = await freshClient();
    const owner = Keypair.random();
    const guardian = Keypair.random();
    await upsertPot(client, { ...POT, owner_public_key: owner.publicKey(), token_sac_id: POT.token_sac_id });
    await client.execute({
      sql: "INSERT INTO members (pot_id, public_key, role, display_name, joined_at) VALUES (?, ?, 'guardian', 'Grace', '2026-12-15T12:00:00.000Z')",
      args: [POT.pot_id, guardian.publicKey()],
    });
    const now = new Date("2026-12-15T12:00:00.000Z");
    const timestamp = now.getTime();
    const pendingSign = (nonce: string) =>
      Buffer.from(owner.sign(Buffer.from(pendingSigningMessage(POT.pot_id, "150000000", nonce, timestamp), "utf8"))).toString("base64");

    const created = await createPendingPayment(client, {
      id: "pending-1",
      potId: POT.pot_id,
      amountUnits: "150000000",
      purpose: "Term fees",
      nonce: "pnonce-1",
      timestamp,
      signatureBase64: pendingSign("pnonce-1"),
      now,
    });
    expect(created.ok).toBe(true);

    const replay = await createPendingPayment(client, {
      id: "pending-2",
      potId: POT.pot_id,
      amountUnits: "150000000",
      purpose: "Term fees",
      nonce: "pnonce-1",
      timestamp,
      signatureBase64: pendingSign("pnonce-1"),
      now,
    });
    expect(replay).toEqual({ ok: false, reason: "nonce_reused" });

    // Non-guardian cannot approve.
    const stranger = Keypair.random();
    const approveSign = (keypair: Keypair, nonce: string) =>
      Buffer.from(keypair.sign(Buffer.from(approveSigningMessage("pending-1", nonce, timestamp), "utf8"))).toString("base64");
    const notGuardian = await approvePendingPayment(client, {
      pendingId: "pending-1",
      approverPublicKey: stranger.publicKey(),
      nonce: "anonce-1",
      timestamp,
      signatureBase64: approveSign(stranger, "anonce-1"),
      now,
    });
    expect(notGuardian).toEqual({ ok: false, reason: "not_guardian" });

    const approved = await approvePendingPayment(client, {
      pendingId: "pending-1",
      approverPublicKey: guardian.publicKey(),
      nonce: "anonce-2",
      timestamp,
      signatureBase64: approveSign(guardian, "anonce-2"),
      now,
    });
    expect(approved.ok).toBe(true);

    const again = await approvePendingPayment(client, {
      pendingId: "pending-1",
      approverPublicKey: guardian.publicKey(),
      nonce: "anonce-3",
      timestamp,
      signatureBase64: approveSign(guardian, "anonce-3"),
      now,
    });
    expect(again).toEqual({ ok: false, reason: "already_decided" });

    // Execute requires the verified payment row to exist first.
    const tooEarly = await executePendingPayment(client, { pendingId: "pending-1", txHash: "f".repeat(64) });
    expect(tooEarly).toEqual({ ok: false, reason: "payment_missing" });

    await insertPayment(client, {
      tx_hash: "f".repeat(64),
      pot_id: POT.pot_id,
      kind: "spend",
      amount_units: "150000000",
      token: "USDC",
      from_address: owner.publicKey(),
      to_address: POT.owner_public_key,
      purpose: "Term fees",
      funded_by_name: null,
      ledger: 6271000,
      confirmed_at: "2026-12-15T12:30:00.000Z",
    });
    const executed = await executePendingPayment(client, { pendingId: "pending-1", txHash: "f".repeat(64) });
    expect(executed.ok).toBe(true);
    if (executed.ok) expect(executed.pending.status).toBe("executed");
  });
});

describe("Horizon payment verification (fixtures, no network)", () => {
  const recipient = "GD3LJE524IQYI6H5HVM2CVP23LUJVQ3XZ3PP22MBWYDLXWIXXQPT5FPT";

  it("verifies a spend: successful tx, pot contract, token match, payload amount", async () => {
    const payload = new Uint8Array(139);
    payload[0] = 1;
    new DataView(payload.buffer).setBigUint64(115, BigInt(150000000), false);
    const ops = [
      {
        type: "invoke_host_function",
        source_account: POT.owner_public_key,
        parameters: [
          { value: scvalB64(new Address(POT.pot_id).toScVal()) },
          { value: scvalB64(xdr.ScVal.scvSymbol("spend")) },
          { value: scvalB64(xdr.ScVal.scvBytes(Buffer.from(payload))) },
          { value: scvalB64(new Address(POT.token_sac_id).toScVal()) },
          { value: scvalB64(new Address(recipient).toScVal()) },
        ],
      },
    ];
    const fetchFn = fakeFetch({ successful: true, ledger: 6269286, created_at: "2026-12-15T22:28:00Z" }, ops);
    const verified = await verifyPaymentOnHorizon(
      { txHash: "b".repeat(64), potId: POT.pot_id, tokenSacId: POT.token_sac_id, kind: "spend" },
      fetchFn as never,
    );
    expect(verified.amountUnits).toBe("150000000");
    expect(verified.toAddress).toBe(recipient);
    expect(verified.ledger).toBe(6269286);
  });

  it("rejects a spend whose token differs from the pot record", async () => {
    const payload = new Uint8Array(139);
    const ops = [
      {
        type: "invoke_host_function",
        source_account: POT.owner_public_key,
        parameters: [
          { value: scvalB64(new Address(POT.pot_id).toScVal()) },
          { value: scvalB64(xdr.ScVal.scvSymbol("spend")) },
          { value: scvalB64(xdr.ScVal.scvBytes(Buffer.from(payload))) },
          { value: scvalB64(new Address("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC").toScVal()) },
          { value: scvalB64(new Address(recipient).toScVal()) },
        ],
      },
    ];
    const fetchFn = fakeFetch({ successful: true, ledger: 1, created_at: "2026-12-15T22:28:00Z" }, ops);
    await expect(
      verifyPaymentOnHorizon({ txHash: "c".repeat(64), potId: POT.pot_id, tokenSacId: POT.token_sac_id, kind: "spend" }, fetchFn as never),
    ).rejects.toBeInstanceOf(HorizonVerificationError);
  });

  it("verifies a fund transfer to the pot and rejects failed transactions", async () => {
    const ops = [
      {
        type: "invoke_host_function",
        source_account: POT.owner_public_key,
        parameters: [
          { value: scvalB64(new Address(POT.token_sac_id).toScVal()) },
          { value: scvalB64(xdr.ScVal.scvSymbol("transfer")) },
          { value: scvalB64(new Address(POT.owner_public_key).toScVal()) },
          { value: scvalB64(new Address(POT.pot_id).toScVal()) },
          { value: scvalB64(nativeToScVal(BigInt(200000000), { type: "i128" })) },
        ],
      },
    ];
    const okFetch = fakeFetch({ successful: true, ledger: 6269281, created_at: "2026-12-15T22:27:00Z" }, ops);
    const verified = await verifyPaymentOnHorizon(
      { txHash: "d".repeat(64), potId: POT.pot_id, tokenSacId: POT.token_sac_id, kind: "fund" },
      okFetch as never,
    );
    expect(verified.amountUnits).toBe("200000000");
    expect(verified.fromAddress).toBe(POT.owner_public_key);

    const badFetch = fakeFetch({ successful: false, ledger: 6269281, created_at: "2026-12-15T22:27:00Z" }, ops);
    await expect(
      verifyPaymentOnHorizon({ txHash: "e".repeat(64), potId: POT.pot_id, tokenSacId: POT.token_sac_id, kind: "fund" }, badFetch as never),
    ).rejects.toThrow(/not successful/i);
  });
});
