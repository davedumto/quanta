import {
  Account,
  Address,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  StrKey,
  authorizeEntry,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { RPC_URL } from "./stellar";

const FEE = "10000000";

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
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
    const json = await res.json();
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

function authEntryAddress(entry: any): string | null {
  try {
    const creds = typeof entry.credentials === "function" ? entry.credentials() : entry.credentials;
    if (!creds) return null;
    const candidates: any[] = [];
    const raw = typeof creds.address === "function" ? creds.address() : creds.address;
    if (raw) candidates.push(raw);
    const nested = raw && typeof raw.address === "function" ? raw.address() : raw?.address;
    if (nested) candidates.push(nested);
    if (raw && typeof raw === "object" && "address" in raw) candidates.push(raw.address);
    for (const c of candidates) {
      try { return Address.fromScVal(c).toString(); } catch {}
      try { return Address.fromScAddress(c).toString(); } catch {}
    }
    return null;
  } catch {
    return null;
  }
}

function entryMatchesSigner(entry: any, signer: Keypair, sourcePublicKey?: string): boolean {
  if (authEntryAddress(entry) === signer.publicKey()) return true;
  // The transaction source signs with source-account credentials, which
  // carry no address of their own.
  try {
    const creds = typeof entry.credentials === "function" ? entry.credentials() : entry.credentials;
    const credType = String(creds?.switch?.().name ?? creds?.type ?? "");
    if (credType.toLowerCase().includes("sourceaccount")) {
      return sourcePublicKey === signer.publicKey();
    }
  } catch {}
  return false;
}

async function signedAuthEntries(
  entries: any[],
  signer: Keypair,
  validUntil: number,
  sourcePublicKey?: string,
): Promise<any[]> {
  return Promise.all(
    entries.map(async (entry: any) => {
      if (entryMatchesSigner(entry, signer, sourcePublicKey)) {
        return authorizeEntry(entry, signer, validUntil, Networks.TESTNET);
      }
      return entry;
    }),
  );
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
    throw new Error(`add_key_slot simulation error: ${(sim as any).error || "unknown error"}`);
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
export async function signAuthEntryForSigner(txXdr: string, signer: Keypair): Promise<string> {
  const server = new rpc.Server(RPC_URL);
  const parsed = TransactionBuilder.fromXDR(txXdr, Networks.TESTNET) as any;
  const ic = parsed.operations[0].func.invokeContract();
  const contractId = Address.fromScAddress(ic.contractAddress()).toString();
  const fn = ic.functionName();
  const args = ic.args();
  const sourcePublicKey = String(parsed.source);
  const account = await waitForAccount(server, sourcePublicKey);
  const fresh = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.invokeContractFunction({ contract: contractId, function: fn, args }))
    .setTimeout(300)
    .build();
  const sim = await server.simulateTransaction(fresh);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`add_key_slot simulation error: ${(sim as any).error || "unknown error"}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("add_key_slot simulation failed");
  const latest = await server.getLatestLedger();
  const validUntil = Number((latest as any).sequence ?? 0) + 100;
  const entries = (sim as any).result?.auth ?? [];
  const signed = await signedAuthEntries(entries, signer, validUntil, sourcePublicKey);
  if (!signed.some((entry: any) => entryMatchesSigner(entry, signer, sourcePublicKey))) {
    const found = entries.map((entry: any) => authEntryAddress(entry) ?? "source-account").join(", ");
    throw new Error(`No auth entry for this signer (${signer.publicKey()}) was found in the transaction. Entries found for: ${found || "none"}`);
  }
  const resourceTx = rpc.assembleTransaction(fresh, sim).build();
  const enrichedOp: any = resourceTx.operations[0];
  const builder = rpc.assembleTransaction(fresh, sim);
  builder.clearOperations();
  builder.addOperation(
    Operation.invokeHostFunction({
      func: enrichedOp.func,
      auth: signed,
      ...(enrichedOp.source !== undefined && { source: enrichedOp.source }),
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
  const tx = TransactionBuilder.fromXDR(txXdr, Networks.TESTNET) as any;
  const op = tx.operations[0];
  const entries = op.auth ?? [];
  if (entries.some((entry: any) => authEntryAddress(entry) === guardian.publicKey())) {
    const latest = await server.getLatestLedger();
    const validUntil = Number((latest as any).sequence ?? 0) + 100;
    op.auth = await signedAuthEntries(entries, guardian, validUntil, String(tx.source));
  }
  tx.sign(guardian);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`add_key_slot send failed: ${(sent as any).errorResultXdr || JSON.stringify(sent)}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error("add_key_slot send failed: no transaction hash returned");
  try { await pollTransaction(hash); } catch (e) { throw new Error((e instanceof Error ? e.message : String(e)) + " (tx " + hash + ")"); }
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
}): Promise<{ hash: string }> {
  const server = new rpc.Server(RPC_URL);
  const account = await waitForAccount(server, params.owner.publicKey());
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.invokeContractFunction({
        contract: params.contractId,
        function: "set_guardian",
        args: [new Address(params.newGuardianAddress).toScVal()],
      }),
    )
    .setTimeout(120)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`set_guardian simulation error: ${(sim as any).error || "unknown error"}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("set_guardian simulation failed");
  const latest = await server.getLatestLedger();
  const validUntil = Number((latest as any).sequence ?? 0) + 100;
  const auth = await signedAuthEntries((sim as any).result?.auth ?? [], params.currentGuardian, validUntil);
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
    throw new Error(`set_guardian send failed: ${(sent as any).errorResultXdr || "send error"}`);
  }
  const hash = String(sent.hash || "");
  if (!hash) throw new Error("set_guardian send failed: no transaction hash returned");
  await pollTransaction(hash);
  return { hash };
}
