import {
  Account,
  Address,
  Asset,
  Keypair,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
  authorizeEntry,
  hash,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { bytesToHex, hexToBytes } from "./payload";
import { readCaps, readKeySlots, type KeySlot, type PotCaps } from "./readPot";
import type { TokenSymbol } from "./amounts";
import {
  NETWORK_PASSPHRASE,
  QUANTA_VAULT_WASM_HASH,
  REFERENCE_CONTRACT_ID,
  RPC_URL,
  USDC_CODE,
  USDC_ISSUER,
  explorerTx,
} from "./stellar";

// All keys are generated in this browser. Nothing secret is ever sent to a
// server: the only network calls are Friendbot (public addresses) and Stellar
// RPC (signed transactions).

export type CreateStep =
  | "fundParent"
  | "fundGuardian"
  | "trustline"
  | "deploy"
  | "initialize"
  | "addKeySlot"
  | "verify";

export type CreateProgress = {
  step: CreateStep;
  label: string;
  status: "running" | "done" | "failed";
  hash?: string;
  explorer?: string;
  detail?: string;
  error?: string;
};

export type GeneratedKeys = {
  parent: Keypair;
  guardian: Keypair;
  opsEd: Keypair;
  guardianMlDsaPublicKey: Uint8Array;
  guardianMlDsaSecretKey: Uint8Array;
};

export type CreatePotResult = {
  contractId: string;
  createdAt: string;
  parentPublicKey: string;
  guardianPublicKey: string;
  guardianMlDsaPublicKeyHex: string;
  opsEdPublicKey: string;
  mlSlotId: number;
  parentSecret: string;
  guardianEdSecret: string;
  guardianMlDsaSecretHex: string;
  opsEdSecret: string;
  deployHash: string;
  initializeHash: string;
  addSlotHash: string;
  /** Token chosen for this pot, stored on the browser pot record. The patched
   * contract checks that token_id matches the signed payload; the record
   * itself is still local to one browser. */
  token: TokenSymbol;
  caps: { perTx: bigint; perPeriod: bigint; periodS: bigint };
};

export type CreatePotDeps = {
  generateKeys?: () => Promise<GeneratedKeys>;
  fundAccount?: (publicKey: string) => Promise<void>;
  readCaps?: () => Promise<PotCaps>;
  deploy?: (params: { parent: Keypair; salt: Uint8Array }) => Promise<{ hash: string; contractId: string }>;
  initialize?: (params: {
    contractId: string;
    owner: string;
    guardian: string;
    opsEdPublicKey: Uint8Array;
    perTx: bigint;
    perPeriod: bigint;
    signer: Keypair;
  }) => Promise<{ hash: string }>;
  addKeySlot?: (params: {
    contractId: string;
    owner: Keypair;
    guardian: Keypair;
    guardianPublicKey: string;
    mlDsaPublicKey: Uint8Array;
  }) => Promise<{ hash: string }>;
  readKeySlots?: (contractId: string) => Promise<KeySlot[]>;
  addTrustline?: (parent: Keypair) => Promise<{ hash: string }>;
  now?: () => Date;
  salt?: Uint8Array;
};

const FEE = "10000000";
const CREATE_POLL_TIMEOUT_MS = 60_000;

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

function simulationErrorText(sim: unknown): string {
  const raw = (sim as { error?: unknown })?.error;
  if (typeof raw === "string" && raw.length > 0) return raw;
  return "simulation failed";
}

async function generateKeysInBrowser(): Promise<GeneratedKeys> {
  const { Keypair: KeypairCtor } = await import("@stellar/stellar-sdk");
  const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa");
  const seed = crypto.getRandomValues(new Uint8Array(32));
  const ml = ml_dsa65.keygen(seed);
  return {
    parent: KeypairCtor.random(),
    guardian: KeypairCtor.random(),
    opsEd: KeypairCtor.random(),
    guardianMlDsaPublicKey: ml.publicKey,
    guardianMlDsaSecretKey: ml.secretKey,
  };
}

async function friendbot(publicKey: string): Promise<void> {
  const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`);
  const text = await res.text();
  if (!res.ok) throw new Error(`Friendbot failed (${res.status}): ${text.slice(0, 300)}`);
  if (!text.includes('"hash"') && !text.includes('"successful"') && !text.includes('"id"')) {
    throw new Error(`Friendbot unexpected response: ${text.slice(0, 300)}`);
  }
}

async function waitForAccount(server: rpc.Server, publicKey: string, tries = 15): Promise<Account> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const account = await server.getAccount(publicKey);
      return new Account(publicKey, account.sequenceNumber());
    } catch (e) {
      lastErr = e;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw new Error(`Account not found after funding: ${publicKey}. ${errorText(lastErr)}`);
}

async function pollTransaction(hashToPoll: string, timeoutMs: number): Promise<any> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: { hash: hashToPoll } }),
    });
    const json = await res.json();
    const result = json?.result;
    if (result?.status === "SUCCESS") return result;
    if (result?.status === "FAILED") {
      throw new Error(`Transaction FAILED on-chain. hash=${hashToPoll} result=${result?.resultXdr || "failed"}`);
    }
  }
  throw new Error(`Transaction status UNKNOWN after ${Math.round(timeoutMs / 1000)}s. hash=${hashToPoll}`);
}

async function simulateOrThrow(server: rpc.Server, tx: any, label: string): Promise<any> {
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`${label} simulation error: ${simulationErrorText(sim)}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) {
    throw new Error(`${label} simulation failed`);
  }
  return sim;
}

async function submitAndPoll(
  server: rpc.Server,
  tx: any,
  signer: Keypair,
  label: string,
): Promise<{ hash: string; result: any }> {
  const sim = await simulateOrThrow(server, tx, label);
  const prepared = rpc.assembleTransaction(tx, sim).build();
  prepared.sign(signer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`${label} send failed: ${(sent as any).errorResultXdr || "send error"}`);
  }
  const txHash = String(sent.hash || "");
  if (!txHash) throw new Error(`${label} send failed: no transaction hash returned`);
  const result = await pollTransaction(txHash, CREATE_POLL_TIMEOUT_MS);
  return { hash: txHash, result };
}

async function submitClassicAndPoll(
  server: rpc.Server,
  tx: any,
  signer: Keypair,
  label: string,
): Promise<{ hash: string }> {
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`${label} send failed: ${(sent as any).errorResultXdr || "send error"}`);
  }
  const txHash = String(sent.hash || "");
  if (!txHash) throw new Error(`${label} send failed: no transaction hash returned`);
  await pollTransaction(txHash, CREATE_POLL_TIMEOUT_MS);
  return { hash: txHash };
}

/** Adds the classic USDC trustline the parent account needs to hold USDC. */
async function addUsdcTrustline(parent: Keypair): Promise<{ hash: string }> {
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, parent.publicKey());
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset: new Asset(USDC_CODE, USDC_ISSUER) }))
    .setTimeout(60)
    .build();
  return submitClassicAndPoll(server, tx, parent, "USDC trustline");
}

export function deriveContractId(sourcePublicKey: string, salt: Uint8Array): string {
  const networkId = hash(new TextEncoder().encode(NETWORK_PASSPHRASE) as unknown as Buffer);
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId,
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(sourcePublicKey).toScAddress(),
          salt: Uint8Array.from(salt) as unknown as Buffer,
        }),
      ),
    }),
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}

async function deployVault(parent: Keypair, salt: Uint8Array): Promise<{ hash: string; contractId: string }> {
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, parent.publicKey());
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.createCustomContract({
        wasmHash: hexToBytes(QUANTA_VAULT_WASM_HASH),
        address: Address.fromString(parent.publicKey()),
        salt: Uint8Array.from(salt) as unknown as Buffer,
      }),
    )
    .setTimeout(60)
    .build();
  const { hash: txHash } = await submitAndPoll(server, tx, parent, "Deploy");
  return { hash: txHash, contractId: deriveContractId(parent.publicKey(), salt) };
}

async function initializeVault(params: {
  contractId: string;
  owner: string;
  guardian: string;
  opsEdPublicKey: Uint8Array;
  perTx: bigint;
  perPeriod: bigint;
  signer: Keypair;
}): Promise<{ hash: string }> {
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, params.signer.publicKey());
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.invokeContractFunction({
        contract: params.contractId,
        function: "initialize",
        args: [
          new Address(params.owner).toScVal(),
          new Address(params.guardian).toScVal(),
          xdr.ScVal.scvBytes(params.opsEdPublicKey as unknown as Buffer),
          nativeToScVal(params.perTx, { type: "i128" }),
          nativeToScVal(params.perPeriod, { type: "i128" }),
        ],
      }),
    )
    .setTimeout(60)
    .build();
  const { hash: txHash } = await submitAndPoll(server, tx, params.signer, "Initialize");
  return { hash: txHash };
}

function authEntryPublicKey(entry: any): string | null {
  try {
    const creds = typeof entry.credentials === "function" ? entry.credentials() : entry.credentials;
    const credType = creds?.switch?.().name ?? creds?.type;
    if (credType !== "sorobanCredentialsAddress") return null;
    const address = typeof creds.address === "function" ? creds.address() : creds.address;
    const scAddr = typeof address.address === "function" ? address.address() : address.address;
    const scType = scAddr?.switch?.().name ?? scAddr?.type;
    if (scType !== "scAddressTypeAccount") return null;
    const accountId = typeof scAddr.accountId === "function" ? scAddr.accountId() : scAddr.accountId;
    const ed = accountId?.ed25519?.value ?? accountId?.ed25519?.() ?? accountId?.ed25519;
    if (!ed) return null;
    const bytes = ed instanceof Uint8Array ? ed : Uint8Array.from(ed);
    return StrKey.encodeEd25519PublicKey(bytes as unknown as Buffer);
  } catch {
    return null;
  }
}

async function addGuardianMlDsaSlot(params: {
  contractId: string;
  owner: Keypair;
  guardian: Keypair;
  guardianPublicKey: string;
  mlDsaPublicKey: Uint8Array;
}): Promise<{ hash: string }> {
  if (params.guardian.publicKey() !== params.guardianPublicKey) {
    throw new Error("Guardian secret does not match guardian public key.");
  }
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, params.owner.publicKey());
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.invokeContractFunction({
        contract: params.contractId,
        function: "add_key_slot",
        args: [
          xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("MlDsa65")]),
          xdr.ScVal.scvBytes(params.mlDsaPublicKey as unknown as Buffer),
          xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Ops")]),
        ],
      }),
    )
    .setTimeout(60)
    .build();

  const sim = await simulateOrThrow(server, tx, "add_key_slot");
  const latest = await server.getLatestLedger();
  const validUntil = Number((latest as any).sequence ?? 0) + 100;
  const auth = await Promise.all(
    ((sim as any).result?.auth ?? []).map(async (entry: any) => {
      if (authEntryPublicKey(entry) === params.guardian.publicKey()) {
        return authorizeEntry(entry, params.guardian, validUntil, Networks.TESTNET);
      }
      return entry;
    }),
  );

  // assembleTransaction() only uses auth entries already present on the
  // operation, so rebuild the enriched operation with the guardian's signed
  // entry and then sign the envelope with the owner.
  const resourceTx = rpc.assembleTransaction(tx, sim).build();
  const enrichedOp: any = resourceTx.operations[0];
  const builder = rpc.assembleTransaction(tx, sim);
  builder.clearOperations();
  builder.addOperation(
    Operation.invokeHostFunction({
      func: enrichedOp.func,
      auth,
      ...(enrichedOp.source !== undefined && { source: enrichedOp.source }),
    }),
  );
  const assembled = builder.build();
  assembled.sign(params.owner);

  const sent = await server.sendTransaction(assembled);
  if (sent.status === "ERROR") {
    throw new Error(`add_key_slot send failed: ${(sent as any).errorResultXdr || "send error"}`);
  }
  const txHash = String(sent.hash || "");
  if (!txHash) throw new Error("add_key_slot send failed: no transaction hash returned");
  await pollTransaction(txHash, CREATE_POLL_TIMEOUT_MS);
  return { hash: txHash };
}

/**
 * Creates a pot end to end in this browser: keys, Friendbot funding, deploy
 * from the pre-uploaded WASM hash, initialize with the reference contract's
 * caps, then the guardian ML-DSA-65 slot. Throws on the first real failure.
 */
export async function createPot(
  options: {
    token?: TokenSymbol;
    /** Per-payment and monthly limits chosen by the user, in integer base
     * units. Must not exceed the contract limits read from the reference pot. */
    limits?: { perTx: bigint; perPeriod: bigint };
    onProgress?: (progress: CreateProgress) => void;
    deps?: CreatePotDeps;
  } = {},
): Promise<CreatePotResult> {
  const deps = options.deps ?? {};
  const token = options.token ?? "XLM";
  const report = options.onProgress ?? (() => {});
  const now = deps.now ?? (() => new Date());

  const keys = await (deps.generateKeys ?? generateKeysInBrowser)();
  const caps = await (deps.readCaps ?? (() => readCaps(REFERENCE_CONTRACT_ID)))();
  const chosen = options.limits ?? { perTx: caps.perTx, perPeriod: caps.perPeriod };
  if (chosen.perTx <= BigInt(0) || chosen.perPeriod <= BigInt(0)) {
    throw new Error("Limits must be above zero.");
  }
  if (chosen.perTx > caps.perTx || chosen.perPeriod > caps.perPeriod) {
    throw new Error("That limit is higher than the contract allows. Lower it and try again.");
  }
  if (chosen.perTx > chosen.perPeriod) {
    throw new Error("The per-payment limit cannot be higher than the monthly limit.");
  }

  const fund = deps.fundAccount ?? friendbot;
  report({ step: "fundParent", label: "Fund parent account", status: "running" });
  await fund(keys.parent.publicKey());
  report({ step: "fundParent", label: "Fund parent account", status: "done", detail: "Funded with Friendbot" });

  report({ step: "fundGuardian", label: "Fund guardian account", status: "running" });
  await fund(keys.guardian.publicKey());
  report({ step: "fundGuardian", label: "Fund guardian account", status: "done", detail: "Funded with Friendbot" });

  if (token === "USDC") {
    report({
      step: "trustline",
      label: "Add USDC trustline to parent account",
      status: "running",
    });
    const trustline = await (deps.addTrustline ?? addUsdcTrustline)(keys.parent);
    report({
      step: "trustline",
      label: "Add USDC trustline to parent account",
      status: "done",
      hash: trustline.hash,
      explorer: explorerTx(trustline.hash),
      detail: "The vault contract does not need a trustline",
    });
  }

  const salt = deps.salt ?? crypto.getRandomValues(new Uint8Array(32));

  report({ step: "deploy", label: "Deploy vault from WASM hash", status: "running" });
  const deployed = deps.deploy
    ? await deps.deploy({ parent: keys.parent, salt })
    : await deployVault(keys.parent, salt);
  report({
    step: "deploy",
    label: "Deploy vault from WASM hash",
    status: "done",
    hash: deployed.hash,
    explorer: explorerTx(deployed.hash),
    detail: deployed.contractId,
  });

  report({ step: "initialize", label: "Initialize caps and owner", status: "running" });
  const initialized = await (deps.initialize ?? initializeVault)({
    contractId: deployed.contractId,
    owner: keys.parent.publicKey(),
    guardian: keys.guardian.publicKey(),
    opsEdPublicKey: keys.opsEd.rawPublicKey(),
    perTx: chosen.perTx,
    perPeriod: chosen.perPeriod,
    signer: keys.parent,
  });
  report({
    step: "initialize",
    label: "Initialize caps and owner",
    status: "done",
    hash: initialized.hash,
    explorer: explorerTx(initialized.hash),
  });

  report({ step: "addKeySlot", label: "Register guardian ML-DSA-65 slot", status: "running" });
  const added = await (deps.addKeySlot ?? addGuardianMlDsaSlot)({
    contractId: deployed.contractId,
    owner: keys.parent,
    guardian: keys.guardian,
    guardianPublicKey: keys.guardian.publicKey(),
    mlDsaPublicKey: keys.guardianMlDsaPublicKey,
  });
  report({
    step: "addKeySlot",
    label: "Register guardian ML-DSA-65 slot",
    status: "done",
    hash: added.hash,
    explorer: explorerTx(added.hash),
  });

  report({ step: "verify", label: "Verify key slots on testnet", status: "running" });
  const slots = await (deps.readKeySlots ?? readKeySlots)(deployed.contractId);
  const expectedPubkeyHex = bytesToHex(keys.guardianMlDsaPublicKey);
  const mlSlot = slots.find((slot) => slot.scheme === "MlDsa65" && slot.active && slot.pubkeyHex === expectedPubkeyHex);
  if (!mlSlot) {
    throw new Error(
      `add_key_slot transaction ${added.hash} succeeded, but no active MlDsa65 slot with the generated key was read back. Slots: ${
        slots.map((slot) => `${slot.id}:${slot.scheme}:${slot.active}`).join(", ") || "(none)"
      }`,
    );
  }
  report({ step: "verify", label: "Verify key slots on testnet", status: "done", detail: `slot ${mlSlot.id}` });

  return {
    contractId: deployed.contractId,
    createdAt: now().toISOString(),
    parentPublicKey: keys.parent.publicKey(),
    guardianPublicKey: keys.guardian.publicKey(),
    guardianMlDsaPublicKeyHex: expectedPubkeyHex,
    opsEdPublicKey: keys.opsEd.publicKey(),
    mlSlotId: mlSlot.id,
    parentSecret: keys.parent.secret(),
    guardianEdSecret: keys.guardian.secret(),
    guardianMlDsaSecretHex: bytesToHex(keys.guardianMlDsaSecretKey),
    opsEdSecret: keys.opsEd.secret(),
    deployHash: deployed.hash,
    initializeHash: initialized.hash,
    addSlotHash: added.hash,
    token,
    caps: { perTx: chosen.perTx, perPeriod: chosen.perPeriod, periodS: caps.periodS },
  };
}

export { errorText as createPotErrorText };
