import { NextResponse } from "next/server";
import { getDb, runMigration } from "../../../lib/server/db";
import { createSignedInvite, type MemberRole } from "../../../lib/server/store";
import { generateInviteToken, hashInviteToken } from "../../../lib/server/invite";

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return bad("Request body must be JSON.");
  }
  const { potId, nonce, timestamp, signature, role } = (body ?? {}) as Record<string, unknown>;
  if (typeof potId !== "string" || !potId) return bad("potId is required.");
  if (typeof nonce !== "string" || !nonce) return bad("nonce is required.");
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return bad("timestamp is required.");
  if (typeof signature !== "string" || !signature) return bad("signature is required.");
  const inviteRole: MemberRole = role === "member" ? "member" : "guardian";

  const token = generateInviteToken();
  const client = getDb();
  await runMigration(client);
  const result = await createSignedInvite(client, {
    potId,
    nonce,
    timestamp,
    signatureBase64: signature,
    role: inviteRole,
    tokenHash: hashInviteToken(token),
  });
  if (!result.ok) {
    if (result.reason === "pot_missing") return bad("Pot not found. Create the pot on-chain and register it first.", 404);
    if (result.reason === "stale_timestamp") return bad("Signature timestamp is outside the accepted window.", 401);
    if (result.reason === "nonce_reused") return bad("This signed request has already been used. Create a fresh invite.", 409);
    return bad("Signature does not match the pot owner.", 401);
  }
  // The raw token is returned exactly once; only its hash is stored.
  return NextResponse.json({ token, expiresAt: result.expiresAt, potId, role: inviteRole });
}
