import { Keypair } from "@stellar/stellar-sdk";
import type { Client } from "@libsql/client";
import { inviteStatus } from "./invite";
import { approveSigningMessage, inviteSigningMessage, pendingSigningMessage } from "../inviteMessage";

export type TokenSymbolDb = "XLM" | "USDC";
export type MemberRole = "owner" | "guardian" | "member";
export type PaymentKind = "fund" | "spend";

export type PotRow = {
  pot_id: string;
  name: string;
  token: TokenSymbolDb;
  token_sac_id: string;
  created_at: string;
  owner_public_key: string;
};

export type MemberRow = {
  pot_id: string;
  public_key: string;
  role: MemberRole;
  display_name: string;
  joined_at: string;
};

export type InviteRow = {
  token_hash: string;
  pot_id: string;
  role: MemberRole;
  created_at: string;
  expires_at: string;
  used_at: string | null;
};

export type PaymentRow = {
  tx_hash: string;
  pot_id: string;
  kind: PaymentKind;
  amount_units: string;
  token: TokenSymbolDb;
  from_address: string;
  to_address: string | null;
  purpose: string | null;
  funded_by_name: string | null;
  ledger: number;
  confirmed_at: string;
};

function rows<T>(result: { rows: Record<string, unknown>[] }): T[] {
  return result.rows as unknown as T[];
}

export async function upsertPot(client: Client, pot: PotRow): Promise<PotRow> {
  await client.execute({
    sql: `INSERT INTO pots (pot_id, name, token, token_sac_id, created_at, owner_public_key)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(pot_id) DO NOTHING`,
    args: [pot.pot_id, pot.name, pot.token, pot.token_sac_id, pot.created_at, pot.owner_public_key],
  });
  await client.execute({
    sql: `INSERT INTO members (pot_id, public_key, role, display_name, joined_at)
          VALUES (?, ?, 'owner', 'Owner', ?)
          ON CONFLICT(pot_id, public_key) DO NOTHING`,
    args: [pot.pot_id, pot.owner_public_key, pot.created_at],
  });
  const existing = await getPot(client, pot.pot_id);
  if (!existing) throw new Error("Pot could not be stored.");
  return existing;
}

export async function getPot(client: Client, potId: string): Promise<PotRow | null> {
  const result = await client.execute({ sql: "SELECT * FROM pots WHERE pot_id = ?", args: [potId] });
  return rows<PotRow>(result)[0] ?? null;
}

export async function insertInvite(
  client: Client,
  invite: { tokenHash: string; potId: string; role: MemberRole; createdAt: string; expiresAt: string },
): Promise<InviteRow> {
  await client.execute({
    sql: `INSERT INTO invites (token_hash, pot_id, role, created_at, expires_at, used_at)
          VALUES (?, ?, ?, ?, ?, NULL)`,
    args: [invite.tokenHash, invite.potId, invite.role, invite.createdAt, invite.expiresAt],
  });
  const found = await getInviteByHash(client, invite.tokenHash);
  if (!found) throw new Error("Invite could not be stored.");
  return found;
}

export async function getInviteByHash(client: Client, tokenHash: string): Promise<InviteRow | null> {
  const result = await client.execute({ sql: "SELECT * FROM invites WHERE token_hash = ?", args: [tokenHash] });
  return rows<InviteRow>(result)[0] ?? null;
}

export type AcceptInviteResult =
  | { ok: true; member: MemberRow; pot: PotRow }
  | { ok: false; reason: "not_found" | "expired" | "already_used" | "pot_missing" };

export async function acceptInvite(
  client: Client,
  params: { tokenHash: string; publicKey: string; displayName: string; now?: Date },
): Promise<AcceptInviteResult> {
  const now = params.now ?? new Date();
  const invite = await getInviteByHash(client, params.tokenHash);
  if (!invite) return { ok: false, reason: "not_found" };
  if (invite.used_at) return { ok: false, reason: "already_used" };
  if (new Date(invite.expires_at).getTime() <= now.getTime()) return { ok: false, reason: "expired" };
  const pot = await getPot(client, invite.pot_id);
  if (!pot) return { ok: false, reason: "pot_missing" };

  const tx = await client.transaction("write");
  try {
    await tx.execute({ sql: "UPDATE invites SET used_at = ? WHERE token_hash = ?", args: [now.toISOString(), params.tokenHash] });
    await tx.execute({
      sql: `INSERT INTO members (pot_id, public_key, role, display_name, joined_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(pot_id, public_key) DO UPDATE SET display_name = excluded.display_name`,
      args: [invite.pot_id, params.publicKey, invite.role, params.displayName, now.toISOString()],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  }
  const memberResult = await client.execute({
    sql: "SELECT * FROM members WHERE pot_id = ? AND public_key = ?",
    args: [invite.pot_id, params.publicKey],
  });
  const member = rows<MemberRow>(memberResult)[0];
  if (!member) throw new Error("Member could not be stored.");
  return { ok: true, member, pot };
}

export async function listMembers(client: Client, potId: string): Promise<MemberRow[]> {
  const result = await client.execute({
    sql: "SELECT * FROM members WHERE pot_id = ? ORDER BY joined_at ASC",
    args: [potId],
  });
  return rows<MemberRow>(result);
}

export async function listInvites(client: Client, potId: string): Promise<InviteRow[]> {
  const result = await client.execute({
    sql: "SELECT * FROM invites WHERE pot_id = ? ORDER BY created_at DESC",
    args: [potId],
  });
  return rows<InviteRow>(result);
}

export async function insertPayment(client: Client, payment: PaymentRow): Promise<{ inserted: boolean; row: PaymentRow }> {
  const before = await client.execute({ sql: "SELECT tx_hash FROM payments WHERE tx_hash = ?", args: [payment.tx_hash] });
  const inserted = before.rows.length === 0;
  if (inserted) {
    await client.execute({
      sql: `INSERT INTO payments (tx_hash, pot_id, kind, amount_units, token, from_address, to_address, purpose, funded_by_name, ledger, confirmed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        payment.tx_hash,
        payment.pot_id,
        payment.kind,
        payment.amount_units,
        payment.token,
        payment.from_address,
        payment.to_address,
        payment.purpose,
        payment.funded_by_name,
        payment.ledger,
        payment.confirmed_at,
      ],
    });
  }
  const result = await client.execute({ sql: "SELECT * FROM payments WHERE tx_hash = ?", args: [payment.tx_hash] });
  const row = rows<PaymentRow>(result)[0];
  if (!row) throw new Error("Payment could not be stored.");
  return { inserted, row };
}

export async function listPayments(client: Client, potId: string): Promise<PaymentRow[]> {
  const result = await client.execute({
    sql: "SELECT * FROM payments WHERE pot_id = ? ORDER BY confirmed_at DESC, ledger DESC",
    args: [potId],
  });
  return rows<PaymentRow>(result);
}

export type PotDetails = {
  pot: PotRow;
  members: { public_key: string; role: MemberRole; display_name: string; joined_at: string }[];
  invites: { role: MemberRole; created_at: string; expires_at: string; status: ReturnType<typeof inviteStatus> }[];
  payments: PaymentRow[];
  pendingPayments: PendingRow[];
};

export async function getPotDetails(client: Client, potId: string): Promise<PotDetails | null> {
  const pot = await getPot(client, potId);
  if (!pot) return null;
  const [members, invites, payments, pendingPayments] = await Promise.all([
    listMembers(client, potId),
    listInvites(client, potId),
    listPayments(client, potId),
    listPendingPayments(client, potId),
  ]);
  return {
    pot,
    members: members.map((m) => ({ public_key: m.public_key, role: m.role, display_name: m.display_name, joined_at: m.joined_at })),
    invites: invites.map((i) => ({ role: i.role, created_at: i.created_at, expires_at: i.expires_at, status: inviteStatus(i) })),
    payments,
    pendingPayments,
  };
}

export type CreateSignedInviteResult =
  | { ok: true; tokenHash: string; potId: string; role: MemberRole; createdAt: string; expiresAt: string }
  | { ok: false; reason: "pot_missing" | "bad_signature" | "nonce_reused" | "stale_timestamp" };

const INVITE_WINDOW_MS = 5 * 60 * 1000;

/**
 * Verifies an owner-signed invite request and, in one transaction, stores
 * the invite (hash only) and marks its nonce used. A replayed request —
 * same nonce — is refused even inside the timestamp window.
 */
export async function createSignedInvite(
  client: Client,
  params: {
    potId: string;
    nonce: string;
    timestamp: number;
    signatureBase64: string;
    role: MemberRole;
    tokenHash: string;
    now?: Date;
  },
): Promise<CreateSignedInviteResult> {
  const now = params.now ?? new Date();
  if (Math.abs(now.getTime() - params.timestamp) > INVITE_WINDOW_MS) {
    return { ok: false, reason: "stale_timestamp" };
  }
  const pot = await getPot(client, params.potId);
  if (!pot) return { ok: false, reason: "pot_missing" };

  let valid = false;
  try {
    const owner = Keypair.fromPublicKey(pot.owner_public_key);
    const message = Buffer.from(inviteSigningMessage(params.potId, params.nonce, params.timestamp), "utf8");
    valid = owner.verify(message, Buffer.from(params.signatureBase64, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "bad_signature" };

  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const tx = await client.transaction("write");
  try {
    const existing = await tx.execute({ sql: "SELECT nonce, used_at FROM nonces WHERE nonce = ?", args: [params.nonce] });
    if (existing.rows.length > 0) {
      await tx.rollback();
      return { ok: false, reason: "nonce_reused" };
    }
    await tx.execute({
      sql: "INSERT INTO nonces (nonce, owner_public_key, created_at, used_at) VALUES (?, ?, ?, ?)",
      args: [params.nonce, pot.owner_public_key, createdAt, createdAt],
    });
    await tx.execute({
      sql: "INSERT INTO invites (token_hash, pot_id, role, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, NULL)",
      args: [params.tokenHash, params.potId, params.role, createdAt, expiresAt],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  }
  return { ok: true, tokenHash: params.tokenHash, potId: params.potId, role: params.role, createdAt, expiresAt };
}

export type PendingStatus = "pending" | "approved" | "executed" | "rejected";

export type PendingRow = {
  id: string;
  pot_id: string;
  amount_units: string;
  token: TokenSymbolDb;
  purpose: string | null;
  requested_by: string;
  status: PendingStatus;
  approved_by: string | null;
  approved_at: string | null;
  tx_hash: string | null;
  created_at: string;
  recipient_public_key: string | null;
  payload_hex: string | null;
  guardian_ml_sig_hex: string | null;
  guardian_ml_slot_id: number | null;
};

export async function listPendingPayments(client: Client, potId: string): Promise<PendingRow[]> {
  const result = await client.execute({
    sql: "SELECT * FROM pending_payments WHERE pot_id = ? ORDER BY created_at DESC",
    args: [potId],
  });
  return rows<PendingRow>(result);
}

export type CreatePendingResult =
  | { ok: true; pending: PendingRow }
  | { ok: false; reason: "pot_missing" | "bad_signature" | "nonce_reused" | "stale_timestamp" | "invalid_amount" };

export async function createPendingPayment(
  client: Client,
  params: {
    id: string;
    potId: string;
    amountUnits: string;
    purpose: string | null;
    recipientPublicKey: string;
    payloadHex: string;
    nonce: string;
    timestamp: number;
    signatureBase64: string;
    now?: Date;
  },
): Promise<CreatePendingResult> {
  const now = params.now ?? new Date();
  if (Math.abs(now.getTime() - params.timestamp) > INVITE_WINDOW_MS) return { ok: false, reason: "stale_timestamp" };
  let amount: bigint;
  try {
    amount = BigInt(params.amountUnits);
  } catch {
    return { ok: false, reason: "invalid_amount" };
  }
  if (amount <= BigInt(0)) return { ok: false, reason: "invalid_amount" };
  const pot = await getPot(client, params.potId);
  if (!pot) return { ok: false, reason: "pot_missing" };

  let valid = false;
  try {
    const owner = Keypair.fromPublicKey(pot.owner_public_key);
    const message = Buffer.from(pendingSigningMessage(params.potId, params.amountUnits, params.nonce, params.timestamp), "utf8");
    valid = owner.verify(message, Buffer.from(params.signatureBase64, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "bad_signature" };

  const createdAt = now.toISOString();
  const tx = await client.transaction("write");
  try {
    const existing = await tx.execute({ sql: "SELECT nonce FROM nonces WHERE nonce = ?", args: [params.nonce] });
    if (existing.rows.length > 0) {
      await tx.rollback();
      return { ok: false, reason: "nonce_reused" };
    }
    await tx.execute({
      sql: "INSERT INTO nonces (nonce, owner_public_key, created_at, used_at) VALUES (?, ?, ?, ?)",
      args: [params.nonce, pot.owner_public_key, createdAt, createdAt],
    });
    await tx.execute({
      sql: `INSERT INTO pending_payments (id, pot_id, amount_units, token, purpose, requested_by, status, approved_by, approved_at, tx_hash, created_at, recipient_public_key, payload_hex)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, NULL, ?, ?, ?)`,
      args: [params.id, params.potId, params.amountUnits, pot.token, params.purpose, pot.owner_public_key, createdAt, params.recipientPublicKey, params.payloadHex],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  }
  const created = (await listPendingPayments(client, params.potId)).find((row) => row.id === params.id);
  if (!created) throw new Error("Pending payment could not be stored.");
  return { ok: true, pending: created };
}

export type ApprovePendingResult =
  | { ok: true; pending: PendingRow }
  | { ok: false; reason: "not_found" | "not_guardian" | "bad_signature" | "nonce_reused" | "stale_timestamp" | "already_decided" };

export async function approvePendingPayment(
  client: Client,
  params: {
    pendingId: string;
    approverPublicKey: string;
    guardianMlSigHex: string;
    guardianMlSlotId: number;
    nonce: string;
    timestamp: number;
    signatureBase64: string;
    now?: Date;
  },
): Promise<ApprovePendingResult> {
  const now = params.now ?? new Date();
  if (Math.abs(now.getTime() - params.timestamp) > INVITE_WINDOW_MS) return { ok: false, reason: "stale_timestamp" };
  const found = await client.execute({ sql: "SELECT * FROM pending_payments WHERE id = ?", args: [params.pendingId] });
  const pending = rows<PendingRow>(found)[0];
  if (!pending) return { ok: false, reason: "not_found" };
  if (pending.status !== "pending") return { ok: false, reason: "already_decided" };

  const memberResult = await client.execute({
    sql: "SELECT role FROM members WHERE pot_id = ? AND public_key = ?",
    args: [pending.pot_id, params.approverPublicKey],
  });
  const member = rows<{ role: string }>(memberResult)[0];
  if (!member || member.role !== "guardian") return { ok: false, reason: "not_guardian" };

  let valid = false;
  try {
    const guardian = Keypair.fromPublicKey(params.approverPublicKey);
    const message = Buffer.from(approveSigningMessage(params.pendingId, params.nonce, params.timestamp), "utf8");
    valid = guardian.verify(message, Buffer.from(params.signatureBase64, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "bad_signature" };

  const approvedAt = now.toISOString();
  const tx = await client.transaction("write");
  try {
    const existing = await tx.execute({ sql: "SELECT nonce FROM nonces WHERE nonce = ?", args: [params.nonce] });
    if (existing.rows.length > 0) {
      await tx.rollback();
      return { ok: false, reason: "nonce_reused" };
    }
    await tx.execute({
      sql: "INSERT INTO nonces (nonce, owner_public_key, created_at, used_at) VALUES (?, ?, ?, ?)",
      args: [params.nonce, params.approverPublicKey, approvedAt, approvedAt],
    });
    await tx.execute({
      sql: "UPDATE pending_payments SET status = 'approved', approved_by = ?, approved_at = ?, guardian_ml_sig_hex = ?, guardian_ml_slot_id = ? WHERE id = ?",
      args: [params.approverPublicKey, approvedAt, params.guardianMlSigHex, params.guardianMlSlotId, params.pendingId],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  }
  const updated = (await listPendingPayments(client, pending.pot_id)).find((row) => row.id === params.pendingId);
  if (!updated) throw new Error("Pending payment could not be updated.");
  return { ok: true, pending: updated };
}

export type ExecutePendingResult =
  | { ok: true; pending: PendingRow }
  | { ok: false; reason: "not_found" | "not_approved" | "payment_missing" | "guardian_signature_missing" | "guardian_signature_invalid" };

export async function executePendingPayment(
  client: Client,
  params: {
    pendingId: string;
    txHash: string;
    /** Verifies the stored guardian ML-DSA signature against the slot key. */
    verifyGuardianSignature?: (pending: PendingRow) => Promise<boolean>;
  },
): Promise<ExecutePendingResult> {
  const found = await client.execute({ sql: "SELECT * FROM pending_payments WHERE id = ?", args: [params.pendingId] });
  const pending = rows<PendingRow>(found)[0];
  if (!pending) return { ok: false, reason: "not_found" };
  if (pending.status !== "approved") return { ok: false, reason: "not_approved" };
  if (!pending.guardian_ml_sig_hex || pending.guardian_ml_slot_id === null || !pending.payload_hex) {
    return { ok: false, reason: "guardian_signature_missing" };
  }
  if (params.verifyGuardianSignature) {
    const valid = await params.verifyGuardianSignature(pending);
    if (!valid) return { ok: false, reason: "guardian_signature_invalid" };
  }
  const payment = await client.execute({
    sql: "SELECT tx_hash FROM payments WHERE tx_hash = ? AND pot_id = ? AND kind = 'spend'",
    args: [params.txHash.toLowerCase(), pending.pot_id],
  });
  if (payment.rows.length === 0) return { ok: false, reason: "payment_missing" };
  await client.execute({
    sql: "UPDATE pending_payments SET status = 'executed', tx_hash = ? WHERE id = ?",
    args: [params.txHash.toLowerCase(), params.pendingId],
  });
  const updated = (await listPendingPayments(client, pending.pot_id)).find((row) => row.id === params.pendingId);
  if (!updated) throw new Error("Pending payment could not be updated.");
  return { ok: true, pending: updated };
}
