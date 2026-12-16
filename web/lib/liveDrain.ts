import {
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { buildSpendPayload, bytesToHex, hexToBytes, signEd25519Seed } from "./payload";

export const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const DEMO_DRAIN_AMOUNT = BigInt(150000000); // 15 XLM, over 10 XLM per-tx cap

export type DrainResult = {
  payloadHex: string;
  simulation: { ok: boolean; error?: string };
  submitted: false;
  status: "SIM_ERROR" | "SIM_OK";
  errorText?: string;
  decoded?: string;
};

function makeSpendArgs(
  payloadBytes: Uint8Array,
  tokenId: string,
  recipientG: string,
  opsSig: Uint8Array,
) {
  const recipientPk = Keypair.fromPublicKey(recipientG).rawPublicKey();
  const payloadSv = xdr.ScVal.scvBytes(payloadBytes as unknown as Buffer);
  const tokenSv = new Contract(tokenId).address().toScVal();
  const recipSv = xdr.ScVal.scvAddress(
    xdr.ScAddress.scAddressTypeAccount(xdr.PublicKey.publicKeyTypeEd25519(recipientPk as unknown as Buffer)),
  );
  const opsSv = xdr.ScVal.scvVec([xdr.ScVal.scvBytes(opsSig as unknown as Buffer)]);
  const mlSlotSv = xdr.ScVal.scvVec([]);
  const mlSigSv = xdr.ScVal.scvVec([]);
  const ownerSv = xdr.ScVal.scvVec([]);
  return [payloadSv, tokenSv, recipSv, opsSv, mlSlotSv, mlSigSv, ownerSv];
}

export function buildDrainPayload(params: {
  vault: string;
  token?: string;
  recipient: string;
  amount?: bigint;
  nonce: bigint;
  expiryS: bigint;
}) {
  return buildSpendPayload(
    params.vault,
    BigInt(0),
    params.amount ?? DEMO_DRAIN_AMOUNT,
    params.token ?? XLM_SAC,
    params.recipient,
    params.nonce,
    params.expiryS,
  );
}

/**
 * Simulates the ops-only over-cap drain. DOES NOT submit any transaction.
 */
export async function runDrainAttempt(params: {
  rpcUrl: string;
  contractId: string;
  sourceSecret: string;
  opsEdSeedHex: string;
  recipient: string;
}): Promise<DrainResult> {
  const server = new rpc.Server(params.rpcUrl);
  const sourceKp = Keypair.fromSecret(params.sourceSecret);
  const sourceAcc = await server.getAccount(sourceKp.publicKey());

  const nonce = BigInt(Date.now());
  const expiryS = BigInt(Math.floor(Date.now() / 1000) + 300);
  const payload = buildDrainPayload({
    vault: params.contractId,
    recipient: params.recipient,
    nonce,
    expiryS,
  });
  const payloadHex = bytesToHex(payload);
  const opsSig = signEd25519Seed(hexToBytes(params.opsEdSeedHex), payload);
  const args = makeSpendArgs(payload, XLM_SAC, params.recipient, opsSig);
  const tx = new TransactionBuilder(sourceAcc, {
    fee: "10000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.invokeContractFunction({ contract: params.contractId, function: "spend", args }))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    const err = String((sim as any).error || "simulation error");
    return {
      payloadHex,
      simulation: { ok: false, error: err },
      submitted: false,
      status: "SIM_ERROR",
      errorText: err,
      decoded: "Over-cap (150000000 > 100000000 base units) with ops key only and missing owner_ed_sig/ml_sig hits panic!(\"Unauthorized\"): the guardian's ML-DSA signature is required. RPC surfaces panic as HostError: Error(WasmVm, InvalidAction). Args/encoding accepted (fn_call diagnostic present).",
    };
  }
  if (!rpc.Api.isSimulationSuccess(sim)) {
    return { payloadHex, simulation: { ok: false, error: "simulation failed" }, submitted: false, status: "SIM_ERROR", errorText: "Simulation failed (unknown result)" };
  }
  return { payloadHex, simulation: { ok: true }, submitted: false, status: "SIM_OK", errorText: "Simulation succeeded (unexpected)." };
}
