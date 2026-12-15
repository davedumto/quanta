import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb, runMigration } from "../../../lib/server/db";
import { createPendingPayment } from "../../../lib/server/store";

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
  const { potId, amountUnits, purpose, recipientPublicKey, payloadHex, nonce, timestamp, signature, id } = (body ?? {}) as Record<string, unknown>;
  if (typeof potId !== "string" || !potId) return bad("potId is required.");
  if (typeof amountUnits !== "string" || !amountUnits) return bad("amountUnits is required.");
  if (typeof nonce !== "string" || !nonce) return bad("nonce is required.");
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return bad("timestamp is required.");
  if (typeof signature !== "string" || !signature) return bad("signature is required.");
  if (typeof recipientPublicKey !== "string" || !recipientPublicKey.startsWith("G")) return bad("recipientPublicKey is required.");
  if (typeof payloadHex !== "string" || !/^[0-9a-fA-F]{278}$/.test(payloadHex)) return bad("payloadHex must be the 139-byte spend payload as hex.");

  const client = getDb();
  await runMigration(client);
  const result = await createPendingPayment(client, {
    id: typeof id === "string" && id ? id : randomUUID(),
    potId,
    amountUnits,
    purpose: typeof purpose === "string" && purpose.trim() ? purpose.trim().slice(0, 120) : null,
    recipientPublicKey,
    payloadHex: payloadHex.toLowerCase(),
    nonce,
    timestamp,
    signatureBase64: signature,
  });
  if (!result.ok) {
    if (result.reason === "pot_missing") return bad("Pot not found.", 404);
    if (result.reason === "invalid_amount") return bad("Amount must be above zero.");
    if (result.reason === "nonce_reused") return bad("This signed request has already been used.", 409);
    if (result.reason === "stale_timestamp") return bad("Signature timestamp is outside the accepted window.", 401);
    return bad("Signature does not match the pot owner.", 401);
  }
  return NextResponse.json({ pending: result.pending });
}
