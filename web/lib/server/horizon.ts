import { Address, xdr, scValToNative } from "@stellar/stellar-sdk";

export const HORIZON_URL = "https://horizon-testnet.stellar.org";

export type VerifiedPayment = {
  kind: "fund" | "spend";
  amountUnits: string;
  fromAddress: string;
  toAddress: string;
  ledger: number;
  confirmedAt: string;
};

export class HorizonVerificationError extends Error {}

type FetchFn = (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

type HorizonTx = { successful?: unknown; ledger?: unknown; created_at?: unknown; source_account?: unknown };
type HorizonOperation = {
  type?: unknown;
  source_account?: unknown;
  parameters?: { value?: unknown }[];
};
type HorizonOpsBody = { _embedded?: { records?: HorizonOperation[] } };

async function fetchJson<T>(fetchFn: FetchFn, url: string): Promise<T> {
  const res = await fetchFn(url);
  if (!res.ok) throw new HorizonVerificationError(`Horizon request failed (${res.status}) for ${url}`);
  return (await res.json()) as T;
}

function decodeScVal(base64: string): xdr.ScVal {
  return xdr.ScVal.fromXDR(base64, "base64");
}

function operationArgs(record: HorizonOperation): { contractId: string; fn: string; args: xdr.ScVal[] } | null {
  const params = (record.parameters ?? []).filter(
    (p): p is { value: string } => typeof p?.value === "string",
  );
  if (params.length < 2) return null;
  try {
    const contractId = Address.fromScVal(decodeScVal(params[0].value)).toString();
    const fn = String(scValToNative(decodeScVal(params[1].value)));
    return { contractId, fn, args: params.slice(2).map((p) => decodeScVal(p.value)) };
  } catch {
    return null;
  }
}

/** Amount from a 139-byte spend payload: signed i128 big-endian at bytes 107..123. */
export function amountFromSpendPayload(payload: Uint8Array): bigint {
  if (payload.length !== 139) throw new HorizonVerificationError("Spend payload is not 139 bytes.");
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const high = view.getBigInt64(107, false);
  const low = view.getBigUint64(115, false);
  return (high << BigInt(64)) | low;
}

/**
 * Verifies a reported fund/spend against Horizon before any row is written.
 * The transaction must exist, be successful, involve the pot, use the pot's
 * token SAC, and carry the expected amount shape.
 */
export async function verifyPaymentOnHorizon(
  params: { txHash: string; potId: string; tokenSacId: string; kind: "fund" | "spend" },
  fetchFn: FetchFn = (url) => fetch(url) as never,
): Promise<VerifiedPayment> {
  const tx = await fetchJson<HorizonTx>(fetchFn, `${HORIZON_URL}/transactions/${params.txHash}`);
  if (!tx?.successful) throw new HorizonVerificationError("Transaction is not successful on Horizon.");
  const ledger = Number(tx.ledger);
  const confirmedAt = String(tx.created_at ?? "");
  const opsBody = await fetchJson<HorizonOpsBody>(fetchFn, `${HORIZON_URL}/transactions/${params.txHash}/operations`);
  const records: HorizonOperation[] = opsBody?._embedded?.records ?? [];

  for (const record of records) {
    const parsed = operationArgs(record);
    if (!parsed) continue;

    if (params.kind === "fund") {
      if (parsed.contractId !== params.tokenSacId || parsed.fn !== "transfer") continue;
      const from = Address.fromScVal(parsed.args[0]).toString();
      const to = Address.fromScVal(parsed.args[1]).toString();
      if (to !== params.potId) continue;
      const amount = BigInt(String(scValToNative(parsed.args[2])));
      if (amount <= BigInt(0)) throw new HorizonVerificationError("Fund amount is not positive.");
      return { kind: "fund", amountUnits: amount.toString(), fromAddress: from, toAddress: to, ledger, confirmedAt };
    }

    if (parsed.contractId !== params.potId || parsed.fn !== "spend") continue;
    const payload = parsed.args[0].bytes() as Uint8Array;
    const tokenId = Address.fromScVal(parsed.args[1]).toString();
    if (tokenId !== params.tokenSacId) {
      throw new HorizonVerificationError("Spend token does not match the pot's token.");
    }
    const recipient = Address.fromScVal(parsed.args[2]).toString();
    const amount = amountFromSpendPayload(Uint8Array.from(payload));
    if (amount <= BigInt(0)) throw new HorizonVerificationError("Spend amount is not positive.");
    const source = String(record.source_account ?? tx.source_account ?? "");
    return { kind: "spend", amountUnits: amount.toString(), fromAddress: source, toAddress: recipient, ledger, confirmedAt };
  }
  throw new HorizonVerificationError(
    params.kind === "fund"
      ? "No matching fund transfer to this pot was found in the transaction."
      : "No matching spend from this pot was found in the transaction.",
  );
}
