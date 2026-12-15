import { NextResponse } from "next/server";
import { getDb, runMigration } from "../../../lib/server/db";
import { getPot, insertPayment } from "../../../lib/server/store";
import { verifyPaymentOnHorizon, HorizonVerificationError } from "../../../lib/server/horizon";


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
  const { txHash, potId, kind, purpose, fundedByName } = (body ?? {}) as Record<string, unknown>;
  if (typeof txHash !== "string" || !/^[0-9a-fA-F]{64}$/.test(txHash)) return bad("txHash must be a transaction hash.");
  if (typeof potId !== "string" || !potId) return bad("potId is required.");
  if (kind !== "fund" && kind !== "spend") return bad("kind must be fund or spend.");

  const client = getDb();
  await runMigration(client);
  const pot = await getPot(client, potId);
  if (!pot) return bad("Pot not found. Register the pot first.", 404);

  let verified;
  try {
    verified = await verifyPaymentOnHorizon({ txHash, potId, tokenSacId: pot.token_sac_id, kind });
  } catch (e) {
    const message = e instanceof HorizonVerificationError ? e.message : "Horizon verification failed.";
    return bad(message, 422);
  }

  const { row, inserted } = await insertPayment(client, {
    tx_hash: txHash.toLowerCase(),
    pot_id: potId,
    kind,
    amount_units: verified.amountUnits,
    token: pot.token,
    from_address: verified.fromAddress,
    to_address: kind === "fund" ? null : verified.toAddress,
    purpose: typeof purpose === "string" && purpose.trim() ? purpose.trim().slice(0, 120) : null,
    funded_by_name: typeof fundedByName === "string" && fundedByName.trim() ? fundedByName.trim().slice(0, 80) : null,
    ledger: verified.ledger,
    confirmed_at: verified.confirmedAt,
  });
  return NextResponse.json({ payment: row, inserted });
}
