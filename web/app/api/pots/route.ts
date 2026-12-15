import { NextResponse } from "next/server";
import { getDb, runMigration } from "../../../lib/server/db";
import { upsertPot } from "../../../lib/server/store";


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
  const { potId, name, token, tokenSacId, createdAt, ownerPublicKey } = (body ?? {}) as Record<string, unknown>;
  if (typeof potId !== "string" || potId.length < 10) return bad("potId is required.");
  if (token !== "XLM" && token !== "USDC") return bad("token must be XLM or USDC.");
  if (typeof tokenSacId !== "string" || !tokenSacId) return bad("tokenSacId is required.");
  if (typeof ownerPublicKey !== "string" || !ownerPublicKey.startsWith("G")) return bad("ownerPublicKey is required.");
  if (typeof name !== "string" || !name.trim()) return bad("name is required.");
  if (typeof createdAt !== "string" || !createdAt) return bad("createdAt is required.");

  const client = getDb();
  await runMigration(client);
  const pot = await upsertPot(client, {
    pot_id: potId,
    name: name.trim().slice(0, 120),
    token,
    token_sac_id: tokenSacId,
    created_at: createdAt,
    owner_public_key: ownerPublicKey,
  });
  return NextResponse.json({ pot });
}
