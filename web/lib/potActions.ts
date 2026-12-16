import {
  Account,
  Address,
  Asset,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { buildSpendPayload, hexToBytes, signEd25519Seed } from "./payload";
import { readPotState, readTokenBalance } from "./readPot";
import { formatUnits, type TokenSymbol } from "./amounts";
import { RPC_URL, USDC_CODE, USDC_ISSUER, USDC_SAC, explorerTx } from "./stellar";

const CTX = new TextEncoder().encode("QuantaVault:v1:spend");
// Both testnet tokens use 7 decimals, so these are 20.0 and 15.0 units.
export const FUND_AMOUNT_UNITS = BigInt(200000000);
export const SCHOOL_FEES_UNITS = BigInt(150000000);
// Friendbot gives the parent 10,000 XLM. 400 XLM is enough to buy the fixed
// fund + school-fee amounts on the testnet XLM/USDC market with margin.
export const USDC_SWAP_XLM = "400";

export type ActionStatus = "SUCCESS" | "FAILED" | "UNKNOWN";

/** A transaction the app had to submit before the requested action. */
export type PrepTransaction = {
  label: string;
  hash: string;
  explorer: string;
};

export type ActionResult = {
  status: ActionStatus;
  submitted: boolean;
  hash?: string;
  explorer?: string;
  error?: string;
  simulationError?: string;
  balance?: bigint;
  accumulator?: bigint;
  schoolPublicKey?: string;
  prep?: PrepTransaction;
};

type ServerLike = {
  getAccount: (publicKey: string) => Promise<Account>;
  simulateTransaction: (tx: any) => Promise<any>;
  sendTransaction: (tx: any) => Promise<any>;
  getLatestLedger: () => Promise<any>;
};

type FundPotDeps = {
  server?: ServerLike;
  readTokenBalance?: (address: string, sacId: string) => Promise<bigint>;
  topUpUsdc?: (params: { parent: Keypair; needed: bigint }) => Promise<PrepTransaction | null>;
};

type PaySchoolFeesDeps = {
  server?: ServerLike;
  friendbot?: (publicKey: string) => Promise<void>;
  signMlDsa?: (secretKey: Uint8Array, payload: Uint8Array, context: Uint8Array) => Promise<Uint8Array> | Uint8Array;
  readBalance?: (address: string) => Promise<bigint>;
  readAccumulator?: (contractId: string) => Promise<bigint>;
  addSchoolUsdcTrustline?: (school: Keypair) => Promise<PrepTransaction>;
  pollIntervalMs?: number;
};

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try { return JSON.stringify(e); } catch { return String(e); }
}

async function waitForAccount(server: ServerLike, publicKey: string, tries = 10): Promise<Account> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const a = await server.getAccount(publicKey);
      return new Account(publicKey, a.sequenceNumber());
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error(`Account not found after funding: ${publicKey}. ${errorText(lastErr)}`);
}

async function friendbot(publicKey: string): Promise<void> {
  const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`);
  const text = await res.text();
  if (!res.ok) throw new Error(`Friendbot failed (${res.status}): ${text.slice(0, 300)}`);
  if (!text.includes('"hash"') && !text.includes('"successful"') && !text.includes('"id"')) {
    throw new Error(`Friendbot unexpected response: ${text.slice(0, 300)}`);
  }
}

async function pollTransaction(
  hash: string,
  timeoutMs = 30_000,
  intervalMs = 2000,
): Promise<{ status: string; result?: any }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, intervalMs));
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: { hash } }),
    });
    const json = await res.json();
    const result = json?.result;
    if (result?.status === "SUCCESS") return { status: "SUCCESS", result };
    if (result?.status === "FAILED") return { status: "FAILED", result };
    // NOT_FOUND / pending: keep polling.
  }
  return { status: "UNKNOWN" };
}

function simulationError(sim: any): string | null {
  if (rpc.Api.isSimulationError(sim)) return String(sim?.error || "simulation error");
  if (!rpc.Api.isSimulationSuccess(sim)) return "simulation failed";
  return null;
}

async function submitAndPoll(server: ServerLike, tx: any, signer: Keypair): Promise<{ status: string; hash: string; result?: any }> {
  const sim = await server.simulateTransaction(tx);
  const simErr = simulationError(sim);
  if (simErr) throw new Error(simErr);
  const prepared = rpc.assembleTransaction(tx, sim).build();
  prepared.sign(signer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`send failed: ${(sent as any).errorResultXdr || "send error"}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error("send failed: no transaction hash returned");
  const polled = await pollTransaction(hash);
  return { status: polled.status, hash, result: polled.result };
}

/** Submits a classic (non-Soroban) transaction and waits for its result. */
async function submitClassic(
  server: ServerLike,
  tx: any,
  signer: Keypair,
  label: string,
): Promise<{ hash: string }> {
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`${label} send failed: ${(sent as any).errorResultXdr || "send error"}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error(`${label} send failed: no transaction hash returned`);
  const polled = await pollTransaction(hash);
  if (polled.status === "FAILED") {
    throw new Error(`${label} FAILED on-chain: ${polled.result?.resultXdr || "failed"}`);
  }
  if (polled.status !== "SUCCESS") {
    throw new Error(`${label} status UNKNOWN after 30s. hash=${hash}`);
  }
  return { hash };
}

async function topUpUsdc(
  server: ServerLike,
  parent: Keypair,
  needed: bigint,
  readBalance: (address: string, sacId: string) => Promise<bigint>,
): Promise<PrepTransaction | null> {
  const balance = await readBalance(parent.publicKey(), USDC_SAC);
  if (balance >= needed) return null;
  const shortfall = needed - balance;
  const account = await waitForAccount(server, parent.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: "10000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.pathPaymentStrictSend({
        sendAsset: Asset.native(),
        sendAmount: USDC_SWAP_XLM,
        destination: parent.publicKey(),
        destAsset: new Asset(USDC_CODE, USDC_ISSUER),
        // Buy at least the missing USDC; the DEX may deliver more.
        destMin: formatUnits(shortfall),
        path: [],
      }),
    )
    .setTimeout(60)
    .build();
  const { hash } = await submitClassic(server, tx, parent, "USDC top-up");
  return {
    label: `Top up testnet USDC via the Stellar DEX (${USDC_SWAP_XLM} XLM → USDC)`,
    hash,
    explorer: explorerTx(hash),
  };
}

async function addSchoolUsdcTrustline(server: ServerLike, school: Keypair): Promise<PrepTransaction> {
  const account = await waitForAccount(server, school.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: "10000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.changeTrust({ asset: new Asset(USDC_CODE, USDC_ISSUER) }))
    .setTimeout(60)
    .build();
  const { hash } = await submitClassic(server, tx, school, "School USDC trustline");
  return {
    label: "USDC trustline for the school account (needed to receive USDC)",
    hash,
    explorer: explorerTx(hash),
  };
}

export async function fundPot(params: {
  contractId: string;
  parentSecret: string;
  token: TokenSymbol;
  tokenSacId: string;
  /** Amount in integer base units. Defaults to the standard fund amount. */
  amountUnits?: bigint;
  deps?: FundPotDeps;
}): Promise<ActionResult> {
  const amount = params.amountUnits ?? FUND_AMOUNT_UNITS;
  if (amount <= BigInt(0)) {
    return { status: "FAILED", submitted: false, error: "Enter an amount above zero." };
  }
  const deps = params.deps ?? {};
  let prep: PrepTransaction | null = null;
  try {
    const server = deps.server ?? (new rpc.Server(RPC_URL) as unknown as ServerLike);
    const parent = Keypair.fromSecret(params.parentSecret);
    const readBalance = deps.readTokenBalance ?? readTokenBalance;

    if (params.token === "USDC") {
      prep = await (deps.topUpUsdc ??
        ((p: { parent: Keypair; needed: bigint }) =>
          topUpUsdc(server, p.parent, p.needed, readBalance)))({
        parent,
        needed: amount,
      });
    }

    // Read the account after any top-up: the swap consumes a sequence number,
    // and a transfer built on the pre-swap sequence would fail with txBAD_SEQ.
    const account = await waitForAccount(server, parent.publicKey());

    const tx = new TransactionBuilder(account, {
      fee: "10000000",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.invokeContractFunction({
        contract: params.tokenSacId,
        function: "transfer",
        args: [
          Address.fromString(parent.publicKey()).toScVal(),
          Address.fromString(params.contractId).toScVal(),
          nativeToScVal(amount, { type: "i128" }),
        ],
      }))
      .setTimeout(60)
      .build();

    const sim = await server.simulateTransaction(tx);
    const simErr = simulationError(sim);
    if (simErr) {
      return { status: "FAILED", submitted: false, error: `Fund simulation error: ${simErr}`, prep: prep ?? undefined };
    }
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(parent);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") {
      return { status: "FAILED", submitted: true, error: `Fund send failed: ${(sent as any).errorResultXdr || "send error"}`, prep: prep ?? undefined };
    }
    const hash = String(sent.hash || "");
    if (!hash) return { status: "FAILED", submitted: true, error: "Fund send failed: no transaction hash returned", prep: prep ?? undefined };
    const polled = await pollTransaction(hash);
    if (polled.status === "SUCCESS") {
      const balance = await readBalance(params.contractId, params.tokenSacId);
      return { status: "SUCCESS", submitted: true, hash, explorer: explorerTx(hash), balance, prep: prep ?? undefined };
    }
    if (polled.status === "FAILED") {
      return { status: "FAILED", submitted: true, error: `Transaction FAILED on-chain: ${polled.result?.resultXdr || "failed"}`, prep: prep ?? undefined };
    }
    return { status: "UNKNOWN", submitted: true, error: `Transaction status UNKNOWN after 30s (hash withheld).`, prep: prep ?? undefined };
  } catch (e) {
    return { status: "FAILED", submitted: false, error: errorText(e), prep: prep ?? undefined };
  }
}

export async function paySchoolFees(params: {
  contractId: string;
  parentSecret: string;
  opsEdSecret: string;
  /** Local ML-DSA signing secret (under-limit path only). For approved
   * over-limit spends, pass mlSignature instead and omit this. */
  guardianMlDsaSecretHex?: string;
  mlSlotId?: number;
  /** Pre-made guardian ML-DSA signature over spendPayload (pending path). */
  mlSignature?: { slotId: number; signature: Uint8Array };
  /** Exact payload bytes to submit (pending path). Built at approval time. */
  spendPayload?: Uint8Array;
  /** Recipient for a prebuilt payload; defaults to a fresh school account. */
  recipientPublicKey?: string;
  schoolKeypair?: Keypair;
  token: TokenSymbol;
  tokenSacId: string;
  /** Amount in integer base units. Defaults to the standard school-fee amount. */
  amountUnits?: bigint;
  deps?: PaySchoolFeesDeps;
}): Promise<ActionResult> {
  const amount = params.amountUnits ?? SCHOOL_FEES_UNITS;
  if (amount <= BigInt(0)) {
    return { status: "FAILED", submitted: false, error: "Enter an amount above zero." };
  }
  const deps = params.deps ?? {};
  try {
    const server = deps.server ?? (new rpc.Server(RPC_URL) as unknown as ServerLike);
    const parent = Keypair.fromSecret(params.parentSecret);
    const opsEd = Keypair.fromSecret(params.opsEdSecret);
    const school = params.schoolKeypair ?? Keypair.random();
    const recipient = params.recipientPublicKey ?? school.publicKey();

    await (deps.friendbot ?? friendbot)(school.publicKey());
    await waitForAccount(server, school.publicKey());

    let prep: PrepTransaction | undefined;
    if (params.token === "USDC") {
      prep = await (deps.addSchoolUsdcTrustline ?? ((k: Keypair) => addSchoolUsdcTrustline(server, k)))(school);
    }

    const account = await waitForAccount(server, parent.publicKey());

    const nonce = BigInt(Date.now());
    const expiryS = BigInt(Math.floor(Date.now() / 1000) + 300);
    const payload =
      params.spendPayload ??
      buildSpendPayload(params.contractId, BigInt(0), amount, params.tokenSacId, recipient, nonce, expiryS);
    if (params.spendPayload && params.spendPayload.length !== 139) {
      return { status: "FAILED", submitted: false, error: "Stored payment payload is invalid." };
    }
    const ownerSig = signEd25519Seed(Uint8Array.from(opsEd.rawSecretKey()), payload);
    let mlSig: Uint8Array;
    let mlSlotId: number;
    if (params.mlSignature) {
      mlSig = params.mlSignature.signature;
      mlSlotId = params.mlSignature.slotId;
    } else if (params.guardianMlDsaSecretHex !== undefined && params.mlSlotId !== undefined) {
      const signMlDsa = deps.signMlDsa ?? (async (sk: Uint8Array, msg: Uint8Array, ctx: Uint8Array) => {
        const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa");
        return ml_dsa65.sign(sk, msg, ctx);
      });
      mlSig = await signMlDsa(hexToBytes(params.guardianMlDsaSecretHex), payload, CTX);
      mlSlotId = params.mlSlotId;
    } else {
      return { status: "FAILED", submitted: false, error: "Guardian signature is missing for this payment." };
    }

    const args = [
      xdr.ScVal.scvBytes(payload as unknown as Buffer),
      new Address(params.tokenSacId).toScVal(),
      new Address(recipient).toScVal(),
      // Always include the ops Ed25519 signature: under the per-payment
      // cap in Grace mode the contract requires exactly this signature
      // (the ML-DSA arguments are ignored there), while over-cap and
      // strict paths ignore it. Sending scvVoid here made every
      // under-cap payment fail simulation with InvalidAction.
      xdr.ScVal.scvBytes(ownerSig as unknown as Buffer),
      nativeToScVal(mlSlotId, { type: "u32" }),
      xdr.ScVal.scvBytes(mlSig as unknown as Buffer),
      xdr.ScVal.scvBytes(ownerSig as unknown as Buffer),
    ];
    const tx = new TransactionBuilder(account, {
      fee: "10000000",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.invokeContractFunction({
        contract: params.contractId,
        function: "spend",
        args,
      }))
      .setTimeout(60)
      .build();

    // The school-fee path must simulate first and must not submit on failure.
    const sim = await server.simulateTransaction(tx);
    const simErr = simulationError(sim);
    if (simErr) {
      return {
        status: "FAILED",
        submitted: false,
        simulationError: simErr,
        error: `School-fee simulation error: ${simErr}`,
        schoolPublicKey: recipient,
        prep,
      };
    }

    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(parent);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") {
      return { status: "FAILED", submitted: true, error: `School-fee send failed: ${(sent as any).errorResultXdr || "send error"}`, prep };
    }
    const hash = String(sent.hash || "");
    if (!hash) {
      return { status: "FAILED", submitted: true, error: "School-fee send failed: no transaction hash returned", prep };
    }
    const polled = await pollTransaction(hash, 30_000, deps.pollIntervalMs);
    if (polled.status === "SUCCESS") {
      const balance = await (deps.readBalance ?? ((address: string) => readTokenBalance(address, params.tokenSacId)))(recipient);
      const accumulator = await (deps.readAccumulator ?? (async (id: string) => (await readPotState(id)).accumulator))(params.contractId);
      return {
        status: "SUCCESS",
        submitted: true,
        hash,
        explorer: explorerTx(hash),
        balance,
        accumulator,
        schoolPublicKey: recipient,
        prep,
      };
    }
    if (polled.status === "FAILED") {
      return { status: "FAILED", submitted: true, error: `Transaction FAILED on-chain: ${polled.result?.resultXdr || "failed"}`, prep };
    }
    return { status: "UNKNOWN", submitted: true, error: "Transaction status UNKNOWN after 30s (hash withheld).", prep };
  } catch (e) {
    return { status: "FAILED", submitted: false, error: errorText(e) };
  }
}
