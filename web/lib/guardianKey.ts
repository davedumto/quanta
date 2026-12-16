import {
  Account,
  Address,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  authorizeEntry,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import type { Transaction } from "@stellar/stellar-sdk";
import { RPC_URL } from "./stellar";

const FEE = "10000000";
type AuthEntry = xdr.SorobanAuthorizationEntry;
type InvokeOp = Extract<Transaction["operations"][number], { type: "invokeHostFunction" }>;

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function simErrorText(sim: rpc.Api.SimulateTransactionResponse): string {
  const record = sim as unknown as { error?: unknown };
  return typeof record.error === "string" && record.error ? record.error : "unknown error";
}

function sendErrorText(sent: unknown): string {
  if (sent && typeof sent === "object") {
    const record = sent as Record<string, unknown>;
    if (typeof record.errorResultXdr === "string") return record.errorResultXdr;
    try {
      return JSON.stringify(sent);
    } catch {
      return "send error";
    }
  }
  return "send error";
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

async function pollTransaction(hash: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: { hash } }),
    });
    const json = (await res.json()) as { result?: { status?: string; resultXdr?: string } };
    if (json?.result?.status === "SUCCESS") return;
    if (json?.result?.status === "FAILED") {
      throw new Error(`Transaction FAILED on-chain: ${json.result.resultXdr || "failed"}`);
    }
  }
  throw new Error(`Transaction status UNKNOWN after polling (hash ${hash}).`);
}

export type GeneratedGuardianKeys = {
  ed25519: Keypair;
  mlDsaPublicKey: Uint8Array;
  mlDsaSecretKey: Uint8Array;
};

/** Generates a fresh guardian identity on this device. Secrets never leave it. */
export async function generateGuardianKeys(): Promise<GeneratedGuardianKeys> {
  const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa");
  const seed = crypto.getRandomValues(new Uint8Array(32));
  const ml = ml_dsa65.keygen(seed);
  return { ed25519: Keypair.random(), mlDsaPublicKey: ml.publicKey, mlDsaSecretKey: ml.secretKey };
}

function authEntryAddress(entry: AuthEntry): string | null {
  try {
    const creds = entry.credentials();
    if (creds.switch().name !== "sorobanCredentialsAddress") return null;
    const raw: unknown = creds.address();
    const candidates: unknown[] = [raw];
    const nested = (raw as { address?: unknown } | null)?.address;
    if (nested !== undefined) candidates.push(nested);
    for (const candidate of candidates) {
      try {
        return Address.fromScAddress(candidate as xdr.ScAddress).toString();
      } catch {}
      try {
        return Address.fromScVal(candidate as xdr.ScVal).toString();
      } catch {}
    }
    return null;
  } catch {
    return null;
  }
}

function entryMatchesSigner(entry: AuthEntry, signer: Keypair, sourcePublicKey?: string): boolean {
  if (authEntryAddress(entry) === signer.publicKey()) return true;
  // The transaction source signs with source-account credentials, which
  // carry no address of their own.
  try {
    const credType = entry.credentials().switch().name;
    if (credType.toLowerCase().includes("sourceaccount")) {
      return sourcePublicKey === signer.publicKey();
    }
  } catch {}
  return false;
}

async function signedAuthEntries(
  entries: AuthEntry[],
  signer: Keypair,
  validUntil: number,
  sourcePublicKey?: string,
): Promise<AuthEntry[]> {
  return Promise.all(
    entries.map(async (entry) => {
      if (entryMatchesSigner(entry, signer, sourcePublicKey)) {
        return authorizeEntry(entry, signer, validUntil, Networks.TESTNET);
      }
      return entry;
    }),
  );
}

function firstInvokeOp(tx: Transaction): InvokeOp {
  const op = tx.operations[0];
  if (!op || op.type !== "invokeHostFunction") throw new Error("Expected an invoke_host_function operation.");
  return op;
}

async function validUntilLedger(server: rpc.Server): Promise<number> {
  const latest = await server.getLatestLedger();
  return latest.sequence + 100;
}

/**
 * Builds an unsigned add_key_slot transaction (source = the new guardian's
 * account) for the guardian's ML-DSA public key, with simulation auth
 * entries attached. The owner signs their entry next; the guardian signs
 * last and submits.
 */
export async function buildAddKeySlotTx(params: {
  contractId: string;
  guardianPublicKey: string;
  mlDsaPublicKey: Uint8Array;
}): Promise<string> {
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, params.guardianPublicKey);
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
    .setTimeout(120)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`add_key_slot simulation error: ${simErrorText(sim)}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("add_key_slot simulation failed");
  const assembled = rpc.assembleTransaction(tx, sim).build();
  return assembled.toXDR();
}

/**
 * Signs the auth entry belonging to `signer` (the pot owner) in a prepared
 * add_key_slot transaction. The transaction is rebuilt from a fresh
 * simulation — the same pattern pot creation uses — so the Soroban data
 * and signed entry survive encoding. No envelope signature is added here.
 */
export async function signAuthEntryForSigner(txXdr: string, signer: Keypair, coSigner?: Keypair): Promise<string> {
  const server = new rpc.Server(RPC_URL);
  const parsed = TransactionBuilder.fromXDR(txXdr, Networks.TESTNET) as unknown as Transaction;
  const ic = firstInvokeOp(parsed).func.invokeContract();
  const contractId = Address.fromScAddress(ic.contractAddress()).toString();
  const fn = String(ic.functionName());
  const args = ic.args();
  const sourcePublicKey = String(parsed.source);
  const account = await waitForAccount(server, sourcePublicKey);
  const fresh = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.invokeContractFunction({ contract: contractId, function: fn, args }))
    .setTimeout(300)
    .build();
  const sim = await server.simulateTransaction(fresh);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`add_key_slot simulation error: ${simErrorText(sim)}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("add_key_slot simulation failed");
  const validUntil = await validUntilLedger(server);
  const entries = sim.result?.auth ?? [];
  let signed = await signedAuthEntries(entries, signer, validUntil, sourcePublicKey);
  if (coSigner) {
    signed = await signedAuthEntries(signed, coSigner, validUntil, sourcePublicKey);
  }
  if (!signed.some((entry) => entryMatchesSigner(entry, signer, sourcePublicKey))) {
    const found = entries.map((entry) => authEntryAddress(entry) ?? "source-account").join(", ");
    throw new Error(`No auth entry for this signer (${signer.publicKey()}) was found in the transaction. Entries found for: ${found || "none"}`);
  }
  const resourceTx = rpc.assembleTransaction(fresh, sim).build();
  const enrichedOp = firstInvokeOp(resourceTx);
  const builder = rpc.assembleTransaction(fresh, sim);
  builder.clearOperations();
  builder.addOperation(
    Operation.invokeHostFunction({
      func: enrichedOp.func,
      auth: signed,
      ...(enrichedOp.source !== undefined && { source: String(enrichedOp.source) }),
    }),
  );
  return builder.build().toXDR();
}

/**
 * Guardian signs and submits the owner-signed transaction. As the
 * transaction source, the guardian authenticates with their envelope
 * signature (source-account credentials need no separate entry
 * signature); any address-credential entry for the guardian is signed
 * in place first. The owner's signed entry is preserved untouched.
 */
export async function submitAddKeySlotAsGuardian(txXdr: string, guardian: Keypair): Promise<{ hash: string }> {
  const server = new rpc.Server(RPC_URL);
  const tx = TransactionBuilder.fromXDR(txXdr, Networks.TESTNET) as unknown as Transaction;
  const op = firstInvokeOp(tx);
  const entries = op.auth ?? [];
  if (entries.some((entry) => authEntryAddress(entry) === guardian.publicKey())) {
    const validUntil = await validUntilLedger(server);
    op.auth = await signedAuthEntries(entries, guardian, validUntil, String(tx.source));
  }
  tx.sign(guardian);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`add_key_slot send failed: ${sendErrorText(sent)}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error("add_key_slot send failed: no transaction hash returned");
  try {
    await pollTransaction(hash);
  } catch (e) {
    throw new Error(`${errorText(e)} (tx ${hash})`);
  }
  return { hash };
}

/**
 * Makes the joined guardian the contract guardian. Both signatures come
 * from the owner browser in this demo: the owner signs the envelope and
 * the placeholder guardian (generated at pot creation) signs its entry.
 */
export async function setGuardianOnChain(params: {
  contractId: string;
  owner: Keypair;
  currentGuardian: Keypair;
  newGuardianAddress: string;
  guardianMlSlotId: number;
}): Promise<{ hash: string }> {
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, params.owner.publicKey());
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.invokeContractFunction({
        contract: params.contractId,
        function: "set_guardian",
        args: [
          new Address(params.newGuardianAddress).toScVal(),
          nativeToScVal(params.guardianMlSlotId, { type: "u32" }),
        ],
      }),
    )
    .setTimeout(120)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`set_guardian simulation error: ${simErrorText(sim)}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("set_guardian simulation failed");
  const validUntil = await validUntilLedger(server);
  const auth = await signedAuthEntries(sim.result?.auth ?? [], params.currentGuardian, validUntil);
  const resourceTx = rpc.assembleTransaction(tx, sim).build();
  const enrichedOp = firstInvokeOp(resourceTx);
  const builder = rpc.assembleTransaction(tx, sim);
  builder.clearOperations();
  builder.addOperation(
    Operation.invokeHostFunction({
      func: enrichedOp.func,
      auth,
      ...(enrichedOp.source !== undefined && { source: String(enrichedOp.source) }),
    }),
  );
  const assembled = builder.build();
  assembled.sign(params.owner);
  const sent = await server.sendTransaction(assembled);
  if (sent.status === "ERROR") {
    throw new Error(`set_guardian send failed: ${sendErrorText(sent)}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error("set_guardian send failed: no transaction hash returned");
  await pollTransaction(hash);
  return { hash };
}

/**
 * Adds a member's ML-DSA public key as a new slot, signed by the owner and
 * the current guardian (both secrets live in the owner browser in this
 * demo). Used while the placeholder guardian is still the contract
 * guardian, before set_guardian is called for the real guardian.
 */
export async function addKeySlotAsOwner(params: {
  contractId: string;
  owner: Keypair;
  currentGuardian: Keypair;
  mlDsaPublicKey: Uint8Array;
}): Promise<{ hash: string }> {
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
    .setTimeout(120)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`add_key_slot simulation error: ${simErrorText(sim)}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("add_key_slot simulation failed");
  const validUntil = await validUntilLedger(server);
  let auth = await signedAuthEntries(sim.result?.auth ?? [], params.owner, validUntil);
  auth = await signedAuthEntries(auth, params.currentGuardian, validUntil);
  const resourceTx = rpc.assembleTransaction(tx, sim).build();
  const enrichedOp = firstInvokeOp(resourceTx);
  const builder = rpc.assembleTransaction(tx, sim);
  builder.clearOperations();
  builder.addOperation(
    Operation.invokeHostFunction({
      func: enrichedOp.func,
      auth,
      ...(enrichedOp.source !== undefined && { source: String(enrichedOp.source) }),
    }),
  );
  const assembled = builder.build();
  assembled.sign(params.owner);
  const sent = await server.sendTransaction(assembled);
  if (sent.status === "ERROR") {
    throw new Error(`add_key_slot send failed: ${sendErrorText(sent)}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error("add_key_slot send failed: no transaction hash returned");
  try {
    await pollTransaction(hash);
  } catch (e) {
    throw new Error(`${errorText(e)} (tx ${hash})`);
  }
  return { hash };
}
