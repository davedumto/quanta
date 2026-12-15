import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { getDb, runMigration } from "../../../../lib/server/db";
import { acceptInvite } from "../../../../lib/server/store";
import { hashInviteToken } from "../../../../lib/server/invite";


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
  const { token, publicKey, name } = (body ?? {}) as Record<string, unknown>;
  if (typeof token !== "string" || !token) return bad("Invite token is required.");
  if (typeof publicKey !== "string" || !StrKey.isValidEd25519PublicKey(publicKey)) {
    return bad("A valid public key is required.");
  }
  if (typeof name !== "string" || !name.trim()) return bad("Please enter your name.");

  const client = getDb();
  await runMigration(client);
  const result = await acceptInvite(client, {
    tokenHash: hashInviteToken(token),
    publicKey,
    displayName: name.trim().slice(0, 80),
  });
  if (!result.ok) {
    if (result.reason === "not_found" || result.reason === "pot_missing") return bad("Invite not found.", 404);
    if (result.reason === "expired") return bad("This invite has expired. Ask the owner for a new link.", 410);
    return bad("This invite has already been used.", 409);
  }
  return NextResponse.json({
    member: result.member,
    pot: {
      pot_id: result.pot.pot_id,
      name: result.pot.name,
      token: result.pot.token,
      token_sac_id: result.pot.token_sac_id,
      owner_public_key: result.pot.owner_public_key,
    },
  });
}
