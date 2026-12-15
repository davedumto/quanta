import { Account, Contract, Networks, TransactionBuilder, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa";
import { RPC_URL } from "../stellar";

export const SPEND_CONTEXT = new TextEncoder().encode("QuantaVault:v1:spend");

/** Verifies an ML-DSA-65 signature over the spend payload bytes. */
export function verifyMlDsaSignature(publicKey: Uint8Array, payload: Uint8Array, signature: Uint8Array): boolean {
  try {
    return ml_dsa65.verify(publicKey, payload, signature, SPEND_CONTEXT);
  } catch {
    return false;
  }
}

/** Reads a key slot's public key from chain via simulation (read-only). */
export async function fetchSlotPublicKey(contractId: string, slotId: number): Promise<Uint8Array> {
  const server = new rpc.Server(RPC_URL);
  const account = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call("get_key_slot", nativeToScVal(slotId, { type: "u32" })))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`get_key_slot simulation error: ${sim.error || "unknown"}`);
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("get_key_slot simulation failed");
  const retval = sim.result?.retval;
  if (!retval) throw new Error("get_key_slot returned no value.");
  const value = scValToNative(retval);
  const record = value instanceof Map ? Object.fromEntries(value) : (value as Record<string, unknown>);
  const pubkey = record?.pubkey;
  if (!(pubkey instanceof Uint8Array)) throw new Error("Key slot public key not found.");
  return pubkey;
}
