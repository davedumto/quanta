import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { getDb, runMigration } from "../../../../../../../lib/server/db";
import { approvePendingPayment } from "../../../../../../../lib/server/store";

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; pendingId: string }> },
) {
  const { pendingId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return bad("Request body must be JSON.");
  }
  const { approverPublicKey, mlSignatureHex, mlSlotId, nonce, timestamp, signature } = (body ?? {}) as Record<string, unknown>;
  if (typeof approverPublicKey !== "string" || !StrKey.isValidEd25519PublicKey(approverPublicKey)) {
    return bad("A valid approver public key is required.");
  }
  if (typeof nonce !== "string" || !nonce) return bad("nonce is required.");
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return bad("timestamp is required.");
  if (typeof signature !== "string" || !signature) return bad("signature is required.");
  if (typeof mlSignatureHex !== "string" || !/^[0-9a-fA-F]{6618}$/.test(mlSignatureHex)) return bad("mlSignatureHex must be the guardian ML-DSA signature as hex.");
  if (typeof mlSlotId !== "number" || !Number.isInteger(mlSlotId) || mlSlotId < 0) return bad("mlSlotId is required.");

  const client = getDb();
  await runMigration(client);
  const result = await approvePendingPayment(client, {
    pendingId,
    approverPublicKey,
    guardianMlSigHex: mlSignatureHex.toLowerCase(),
    guardianMlSlotId: mlSlotId,
    nonce,
    timestamp,
    signatureBase64: signature,
  });
  if (!result.ok) {
    if (result.reason === "not_found") return bad("Pending payment not found.", 404);
    if (result.reason === "not_guardian") return bad("Only the pot guardian can approve.", 403);
    if (result.reason === "already_decided") return bad("This payment has already been decided.", 409);
    if (result.reason === "nonce_reused") return bad("This signed request has already been used.", 409);
    if (result.reason === "stale_timestamp") return bad("Signature timestamp is outside the accepted window.", 401);
    return bad("Signature does not match the guardian key.", 401);
  }
  return NextResponse.json({ pending: result.pending });
}
