import { NextResponse } from "next/server";
import { getDb, runMigration } from "../../../../../../../lib/server/db";
import { executePendingPayment } from "../../../../../../../lib/server/store";
import { fetchSlotPublicKey, verifyMlDsaSignature } from "../../../../../../../lib/server/guardianSig";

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
  const { txHash } = (body ?? {}) as Record<string, unknown>;
  if (typeof txHash !== "string" || !/^[0-9a-fA-F]{64}$/.test(txHash)) return bad("txHash must be a transaction hash.");

  const client = getDb();
  await runMigration(client);
  const { id: potId } = await params;
  const result = await executePendingPayment(client, {
    pendingId,
    txHash,
    verifyGuardianSignature: async (pending) => {
      if (!pending.payload_hex || !pending.guardian_ml_sig_hex || pending.guardian_ml_slot_id === null) return false;
      const publicKey = await fetchSlotPublicKey(potId, pending.guardian_ml_slot_id);
      return verifyMlDsaSignature(
        publicKey,
        Buffer.from(pending.payload_hex, "hex"),
        Buffer.from(pending.guardian_ml_sig_hex, "hex"),
      );
    },
  });
  if (!result.ok) {
    if (result.reason === "not_found") return bad("Pending payment not found.", 404);
    if (result.reason === "not_approved") return bad("This payment has not been approved.", 409);
    if (result.reason === "guardian_signature_missing") return bad("No guardian signature is stored for this payment.", 422);
    if (result.reason === "guardian_signature_invalid") return bad("The stored guardian signature does not verify against the guardian slot key.", 422);
    return bad("No matching spend payment row was found for that transaction.", 422);
  }
  return NextResponse.json({ pending: result.pending });
}
