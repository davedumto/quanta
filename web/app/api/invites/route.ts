import { NextResponse } from "next/server";
import { Keypair } from "@stellar/stellar-sdk";
import { getDb, runMigration } from "../../../lib/server/db";
import { getPot, insertInvite, type MemberRole } from "../../../lib/server/store";
import { generateInviteToken, hashInviteToken, inviteExpiry } from "../../../lib/server/invite";
import { inviteSigningMessage } from "../../../lib/inviteMessage";

export const runtime = "nodejs";

const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return bad("Request body must be JSON.");
  }
  const { potId, nonce, timestamp, signature, role } = body ?? {};
  if (typeof potId !== "string" || !potId) return bad("potId is required.");
  if (typeof nonce !== "string" || !nonce) return bad("nonce is required.");
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return bad("timestamp is required.");
  if (typeof signature !== "string" || !signature) return bad("signature is required.");
  const inviteRole: MemberRole = role === "member" ? "member" : "guardian";

  if (Math.abs(Date.now() - timestamp) > MAX_CLOCK_SKEW_MS) {
    return bad("Signature timestamp is outside the accepted window.", 401);
  }

  const client = getDb();
  await runMigration(client);
  const pot = await getPot(client, potId);
  if (!pot) return bad("Pot not found. Create the pot on-chain and register it first.", 404);

  let valid = false;
  try {
    const owner = Keypair.fromPublicKey(pot.owner_public_key);
    const message = new TextEncoder().encode(inviteSigningMessage(potId, nonce, timestamp));
    valid = owner.verify(message, Buffer.from(signature, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) return bad("Signature does not match the pot owner.", 401);

  const token = generateInviteToken();
  const now = new Date();
  const expires = inviteExpiry(now);
  await insertInvite(client, {
    tokenHash: hashInviteToken(token),
    potId,
    role: inviteRole,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  });
  // The raw token is returned exactly once; only its hash is stored.
  return NextResponse.json({ token, expiresAt: expires.toISOString(), potId, role: inviteRole });
}
