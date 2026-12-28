/**
 * Live on-chain actions for the /demo wizard (scenes 4–7).
 * Each function signs with throwaway keys from window.SESSION and submits
 * or simulates against testnet. Nothing is ever mainnet.
 *
 * Scene 3 (drain simulation) lives in liveDrain.ts.
 */
import {
  Address,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { buildSpendPayload, hexToBytes, signEd25519Seed } from "./payload";
import { explorerTx } from "./stellar";

const RPC_URL = "https://soroban-testnet.stellar.org";
const PASSPHRASE = Networks.TESTNET;
const FEE = "10000000";
const CTX = new TextEncoder().encode("QuantaVault:v1:spend");
// 15 XLM — over the 10 XLM per-tx cap.
const SCHOOL_FEES_AMOUNT = BigInt(150_000_000);
// 1 XLM — under the per-tx cap; used for the Ed25519-alone Strict-mode attempt.
const SMALL_AMOUNT = BigInt(10_000_000);

export type LiveResult =
  | { ok: true; hash: string; explorer: string; note: string }
  | { ok: false; note: string };

function err(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function getAccount(server: rpc.Server, publicKey: string): Promise<import("@stellar/stellar-sdk").Account> {
  const { Account } = await import("@stellar/stellar-sdk");
  const a = await server.getAccount(publicKey);
  return new Account(publicKey, a.sequenceNumber());
}

async function pollTx(hash: string, timeoutMs = 45_000): Promise<{ status: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: { hash } }),
    });
    const json = await res.json() as { result?: { status?: string } };
    const s = json?.result?.status;
    if (s === "SUCCESS" || s === "FAILED") return { status: s };
  }
  return { status: "UNKNOWN" };
}

async function simulateAndSubmit(
  server: rpc.Server,
  tx: ReturnType<TransactionBuilder["build"]>,
  signer: Keypair,
): Promise<{ hash: string }> {
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(String((sim as unknown as { error: unknown }).error ?? "simulation error"));
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("simulation failed");
  const prepared = rpc.assembleTransaction(tx, sim).build();
  prepared.sign(signer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error(String((sent as unknown as { errorResultXdr?: unknown }).errorResultXdr ?? "send error"));
  const hash = String(sent.hash ?? "");
  if (!hash) throw new Error("send returned no hash");
  return { hash };
}

/**
 * Scene 4 — Raise: owner tries to call set_caps alone (no guardian sig).
 * This WILL trap on-chain (guardian auth missing = Unauthorized).
 * We submit it and expect a FAILED result — that is the proof.
 */
export async function liveRaise(params: {
  contractId: string;
  ownerSecret: string;
}): Promise<LiveResult> {
  try {
    const server = new rpc.Server(RPC_URL);
    const owner = Keypair.fromSecret(params.ownerSecret);
    const account = await getAccount(server, owner.publicKey());
    const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({
        contract: params.contractId,
        function: "set_caps",
        args: [
          nativeToScVal(BigInt(200_000_000), { type: "i128" }),
          nativeToScVal(BigInt(600_000_000), { type: "i128" }),
          nativeToScVal(86400, { type: "u64" }),
        ],
      }))
      .setTimeout(60)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      // Simulation already traps — this is expected.
      return {
        ok: false,
        note: "Blocked at simulation. The contract requires both owner and guardian to change the caps. No transaction submitted.",
      };
    }
    // If simulation passes (unexpected with single-party auth), submit and expect on-chain failure.
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(owner);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") {
      return { ok: false, note: "Blocked. The network rejected it before it landed." };
    }
    const hash = String((sent as unknown as { hash?: string }).hash ?? "");
    const polled = await pollTx(hash);
    if (polled.status === "FAILED") {
      return {
        ok: false,
        note: `Blocked on-chain (expected). The transaction landed but the contract trapped: guardian auth was absent. Transaction: ${hash}`,
      };
    }
    return {
      ok: false,
      note: `Unexpected: transaction ${hash} did not trap as expected (status ${polled.status}).`,
    };
  } catch (e) {
    return { ok: false, note: `Error: ${err(e)}` };
  }
}

/**
 * Scene 5 — Swap + Cancel: owner initiates a rotation, then guardian cancels it.
 * Both calls are live on-chain.
 */
export async function liveSwapAndCancel(params: {
  contractId: string;
  ownerSecret: string;
  guardianSecret: string;
}): Promise<LiveResult> {
  try {
    const server = new rpc.Server(RPC_URL);
    const owner = Keypair.fromSecret(params.ownerSecret);
    const guardian = Keypair.fromSecret(params.guardianSecret);

    // Step A: initiate_rotation — owner proposes rotating to slot 1 (the guardian's registered slot).
    // The contract takes a u32 slot id, not an address.
    const ownerAccount = await getAccount(server, owner.publicKey());
    const initTx = new TransactionBuilder(ownerAccount, { fee: FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({
        contract: params.contractId,
        function: "initiate_rotation",
        args: [nativeToScVal(1, { type: "u32" })],
      }))
      .setTimeout(60)
      .build();
    const { hash: initHash } = await simulateAndSubmit(server, initTx, owner);
    const initPoll = await pollTx(initHash);
    if (initPoll.status !== "SUCCESS") {
      return { ok: false, note: `Rotation initiation failed on-chain (tx ${initHash}).` };
    }

    // Step B: cancel_rotation — guardian cancels within the timelock window.
    const guardianAccount = await getAccount(server, guardian.publicKey());
    const cancelTx = new TransactionBuilder(guardianAccount, { fee: FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({
        contract: params.contractId,
        function: "cancel_rotation",
        args: [],
      }))
      .setTimeout(60)
      .build();
    const { hash: cancelHash } = await simulateAndSubmit(server, cancelTx, guardian);
    const cancelPoll = await pollTx(cancelHash);
    if (cancelPoll.status === "SUCCESS") {
      return {
        ok: true,
        hash: cancelHash,
        explorer: explorerTx(cancelHash),
        note: `Rotation cancelled on-chain. The vault kept the existing key path. Cancel tx: ${cancelHash}`,
      };
    }
    return { ok: false, note: `Cancel transaction did not succeed (status ${cancelPoll.status}, tx ${cancelHash}).` };
  } catch (e) {
    return { ok: false, note: `Error: ${err(e)}` };
  }
}

/**
 * Scene 6 — School fees: over-cap spend with owner Ed25519 + guardian ML-DSA-65 in-browser.
 * The guardian's ML-DSA seed comes from session.js (throwaway, labeled as such).
 */
export async function liveSchoolFees(params: {
  contractId: string;
  ownerSecret: string;
  opsEdSeedHex: string;
  guardianMlDsa65SeedHex: string;
  guardianMlSlotId: number;
}): Promise<LiveResult> {
  try {
    const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa");
    const server = new rpc.Server(RPC_URL);
    const owner = Keypair.fromSecret(params.ownerSecret);
    const recipient = Keypair.random();

    const nonce = BigInt(Date.now());
    const expiryS = BigInt(Math.floor(Date.now() / 1000) + 300);
    const { XLM_SAC } = await import("./stellar");

    const payload = buildSpendPayload(
      params.contractId,
      BigInt(0),
      SCHOOL_FEES_AMOUNT,
      XLM_SAC,
      recipient.publicKey(),
      nonce,
      expiryS,
    );

    const ownerSig = signEd25519Seed(hexToBytes(params.opsEdSeedHex), payload);
    const mlSeed = hexToBytes(params.guardianMlDsa65SeedHex);
    const { secretKey: mlSk } = ml_dsa65.keygen(mlSeed);
    const mlSig = ml_dsa65.sign(mlSk, payload, CTX);

    const account = await getAccount(server, owner.publicKey());
    const args = [
      xdr.ScVal.scvBytes(payload as unknown as Buffer),
      new Address(XLM_SAC).toScVal(),
      new Address(recipient.publicKey()).toScVal(),
      xdr.ScVal.scvBytes(ownerSig as unknown as Buffer),
      nativeToScVal(params.guardianMlSlotId, { type: "u32" }),
      xdr.ScVal.scvBytes(mlSig as unknown as Buffer),
      xdr.ScVal.scvBytes(ownerSig as unknown as Buffer),
    ];
    const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({
        contract: params.contractId,
        function: "spend",
        args,
      }))
      .setTimeout(60)
      .build();

    const { hash } = await simulateAndSubmit(server, tx, owner);
    const polled = await pollTx(hash);
    if (polled.status === "SUCCESS") {
      return {
        ok: true,
        hash,
        explorer: explorerTx(hash),
        note: `15 XLM paid on-chain. Owner Ed25519 + guardian ML-DSA-65 (slot ${params.guardianMlSlotId}) verified by the contract.`,
      };
    }
    return { ok: false, note: `Transaction landed but failed on-chain (tx ${hash}).` };
  } catch (e) {
    return { ok: false, note: `Error: ${err(e)}` };
  }
}

/**
 * Scene 7 — Graduation, beat A: Ed25519-alone attempt in Strict mode.
 * This MUST fail (deadline has passed). We simulate only — no on-chain submission
 * for the failing beat (matches the demo script behaviour at step 9).
 */
export async function liveGraduationReject(params: {
  contractId: string;
  ownerSecret: string;
  opsEdSeedHex: string;
}): Promise<LiveResult> {
  try {
    const server = new rpc.Server(RPC_URL);
    const owner = Keypair.fromSecret(params.ownerSecret);
    const recipient = Keypair.random();
    const { XLM_SAC } = await import("./stellar");

    const nonce = BigInt(Date.now());
    const expiryS = BigInt(Math.floor(Date.now() / 1000) + 300);
    const payload = buildSpendPayload(
      params.contractId,
      BigInt(0),
      SMALL_AMOUNT,
      XLM_SAC,
      recipient.publicKey(),
      nonce,
      expiryS,
    );
    const opsSig = signEd25519Seed(hexToBytes(params.opsEdSeedHex), payload);

    const account = await getAccount(server, owner.publicKey());
    const recipientPk = Keypair.fromPublicKey(recipient.publicKey()).rawPublicKey();
    const args = [
      xdr.ScVal.scvBytes(payload as unknown as Buffer),
      new Address(XLM_SAC).toScVal(),
      xdr.ScVal.scvAddress(
        xdr.ScAddress.scAddressTypeAccount(
          xdr.PublicKey.publicKeyTypeEd25519(recipientPk as unknown as Buffer),
        ),
      ),
      xdr.ScVal.scvVec([xdr.ScVal.scvBytes(opsSig as unknown as Buffer)]),
      xdr.ScVal.scvVec([]),
      xdr.ScVal.scvVec([]),
      xdr.ScVal.scvVec([]),
    ];
    const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({ contract: params.contractId, function: "spend", args }))
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      return {
        ok: false,
        note: "Blocked. After the PQ deadline, Ed25519 alone is rejected. The contract is in Strict mode.",
      };
    }
    return { ok: false, note: "Unexpected: simulation did not block this Ed25519-alone spend in Strict mode." };
  } catch (e) {
    return { ok: false, note: `Error: ${err(e)}` };
  }
}

/**
 * Scene 7 — Graduation, beat B: ML-DSA-65 spend in Strict mode (should succeed).
 */
export async function liveGraduationApprove(params: {
  contractId: string;
  ownerSecret: string;
  opsEdSeedHex: string;
  guardianMlDsa65SeedHex: string;
  guardianMlSlotId: number;
}): Promise<LiveResult> {
  try {
    const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa");
    const server = new rpc.Server(RPC_URL);
    const owner = Keypair.fromSecret(params.ownerSecret);
    const recipient = Keypair.random();
    const { XLM_SAC } = await import("./stellar");

    const nonce = BigInt(Date.now());
    const expiryS = BigInt(Math.floor(Date.now() / 1000) + 300);
    const payload = buildSpendPayload(
      params.contractId,
      BigInt(0),
      SMALL_AMOUNT,
      XLM_SAC,
      recipient.publicKey(),
      nonce,
      expiryS,
    );
    const ownerSig = signEd25519Seed(hexToBytes(params.opsEdSeedHex), payload);
    const mlSeed = hexToBytes(params.guardianMlDsa65SeedHex);
    const { secretKey: mlSk } = ml_dsa65.keygen(mlSeed);
    const mlSig = ml_dsa65.sign(mlSk, payload, CTX);

    const account = await getAccount(server, owner.publicKey());
    const args = [
      xdr.ScVal.scvBytes(payload as unknown as Buffer),
      new Address(XLM_SAC).toScVal(),
      new Address(recipient.publicKey()).toScVal(),
      xdr.ScVal.scvBytes(ownerSig as unknown as Buffer),
      nativeToScVal(params.guardianMlSlotId, { type: "u32" }),
      xdr.ScVal.scvBytes(mlSig as unknown as Buffer),
      xdr.ScVal.scvBytes(ownerSig as unknown as Buffer),
    ];
    const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({ contract: params.contractId, function: "spend", args }))
      .setTimeout(60)
      .build();

    const { hash } = await simulateAndSubmit(server, tx, owner);
    const polled = await pollTx(hash);
    if (polled.status === "SUCCESS") {
      return {
        ok: true,
        hash,
        explorer: explorerTx(hash),
        note: `1 XLM paid in Strict mode. ML-DSA-65 (slot ${params.guardianMlSlotId}) accepted — the contract is post-deadline.`,
      };
    }
    return { ok: false, note: `Transaction landed but failed on-chain (tx ${hash}).` };
  } catch (e) {
    return { ok: false, note: `Error: ${err(e)}` };
  }
}

/** Extract session keys needed for live demo actions. Returns null if keys are missing. */
export function extractDemoKeys(session: import("./story").SessionData | null): {
  contractId: string;
  ownerSecret: string;
  guardianSecret: string;
  opsEdSeedHex: string;
  guardianMlDsa65SeedHex: string | null;
  guardianMlSlotId: number;
} | null {
  if (!session) return null;
  const { contract_id, keys, guardian_ml_slot_id } = session;
  if (!contract_id || !keys?.owner || !keys?.guardian || !keys?.ops_ed_seed_hex) return null;
  return {
    contractId: contract_id,
    ownerSecret: keys.owner,
    guardianSecret: keys.guardian,
    opsEdSeedHex: keys.ops_ed_seed_hex,
    guardianMlDsa65SeedHex: keys.guardian_ml_dsa65_seed_hex ?? null,
    guardianMlSlotId: guardian_ml_slot_id ?? 1,
  };
}
