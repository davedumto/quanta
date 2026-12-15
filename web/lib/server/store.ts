import type { Client } from "@libsql/client";
import { inviteStatus } from "./invite";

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
};

export async function getPotDetails(client: Client, potId: string): Promise<PotDetails | null> {
  const pot = await getPot(client, potId);
  if (!pot) return null;
  const [members, invites, payments] = await Promise.all([
    listMembers(client, potId),
    listInvites(client, potId),
    listPayments(client, potId),
  ]);
  return {
    pot,
    members: members.map((m) => ({ public_key: m.public_key, role: m.role, display_name: m.display_name, joined_at: m.joined_at })),
    invites: invites.map((i) => ({ role: i.role, created_at: i.created_at, expires_at: i.expires_at, status: inviteStatus(i) })),
    payments,
  };
}
