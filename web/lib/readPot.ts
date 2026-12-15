import { bytesToHex } from "./payload";
import { RPC_URL, XLM_SAC } from "./stellar";

export type PotState = {
  contractId: string;
  perTxCap: bigint;
  perPeriodCap: bigint;
  periodS: bigint;
  accumulator: bigint;
  owner: string;
  guardian: string;
  ledger: number;
  closeTime?: number;
};

export type PotCaps = {
  perTx: bigint;
  perPeriod: bigint;
  periodS: bigint;
  ledger: number;
  closeTime?: number;
};

export type PotConfig = PotCaps & {
  owner: string;
  guardian: string;
};

export type KeySlot = {
  id: number;
  scheme: string;
  purpose: string;
  pubkeyHex: string;
  active: boolean;
  createdS: number;
};

function getMapValue(obj: any, name: string): unknown {
  if (!obj) return undefined;
  if (obj instanceof Map) return obj.get(name);
  return obj[name];
}

function enumName(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  if (value == null) return "";
  return String(value);
}

async function readInstanceStorage(contractId: string): Promise<{ ledger: number; storage: any[] }> {
  const { Address, xdr } = await import("@stellar/stellar-sdk");
  const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(contractId).toScAddress(),
    key: xdr.ScVal.scvLedgerKeyContractInstance(),
    durability: xdr.ContractDataDurability.persistent(),
  }));

  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLedgerEntries", params: { keys: [key.toXDR("base64")] } }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || JSON.stringify(json.error));
  const entry = json.result?.entries?.[0];
  if (!entry) throw new Error(`No contract instance found for ${contractId}`);

  const data = xdr.LedgerEntryData.fromXDR(entry.xdr, "base64").contractData();
  return {
    ledger: Number(json.result?.latestLedger ?? 0),
    storage: data.val().instance().storage() as any[],
  };
}

async function readConfig(contractId: string): Promise<PotConfig> {
  const { Account, Contract, Networks, TransactionBuilder, rpc, scValToNative } = await import("@stellar/stellar-sdk");
  const server = new rpc.Server(RPC_URL);
  const latest = await server.getLatestLedger();
  const ledger = Number((latest as any).sequence ?? 0);
  const closeTime = Number((latest as any).closeTime ?? 0) || undefined;

  // Read-only simulation: no signing, no submission.
  const contract = new Contract(contractId);
  const account = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(contract.call("get_config"))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`get_config simulation error: ${(sim as any).error || "unknown error"}`);
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("get_config simulation failed");

  const cfg = scValToNative((sim as any).result?.retval) as any;
  const perTx = BigInt(String(getMapValue(cfg, "per_tx_cap") ?? ""));
  const perPeriod = BigInt(String(getMapValue(cfg, "per_period_cap") ?? ""));
  const periodS = BigInt(String(getMapValue(cfg, "period_s") ?? ""));
  const owner = String(getMapValue(cfg, "owner") ?? "");
  const guardian = String(getMapValue(cfg, "guardian") ?? "");

  if (!owner || !guardian || !perTx || !perPeriod || !periodS) {
    throw new Error("Could not read required pot fields from contract config");
  }

  return { perTx, perPeriod, periodS, owner, guardian, ledger, closeTime };
}

export async function readCaps(contractId: string): Promise<PotCaps> {
  const cfg = await readConfig(contractId);
  return {
    perTx: cfg.perTx,
    perPeriod: cfg.perPeriod,
    periodS: cfg.periodS,
    ledger: cfg.ledger,
    closeTime: cfg.closeTime,
  };
}

export async function readPotState(contractId: string): Promise<PotState> {
  const { Account, Contract, Networks, TransactionBuilder, rpc, scValToNative } = await import("@stellar/stellar-sdk");
  const cfg = await readConfig(contractId);

  const server = new rpc.Server(RPC_URL);
  const account = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call("get_accumulator"))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`get_accumulator simulation error: ${(sim as any).error || "unknown error"}`);
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("get_accumulator simulation failed");

  const accumulator = BigInt(String(scValToNative((sim as any).result?.retval) ?? ""));

  return {
    contractId,
    perTxCap: cfg.perTx,
    perPeriodCap: cfg.perPeriod,
    periodS: cfg.periodS,
    accumulator,
    owner: cfg.owner,
    guardian: cfg.guardian,
    ledger: cfg.ledger,
    closeTime: cfg.closeTime,
  };
}

export async function readKeySlots(contractId: string): Promise<KeySlot[]> {
  const { scValToNative } = await import("@stellar/stellar-sdk");
  const { storage } = await readInstanceStorage(contractId);
  let raw: any = null;
  for (const item of storage) {
    if (String(scValToNative(item.key())) === "KEYS") {
      raw = scValToNative(item.val());
      break;
    }
  }
  if (!raw) return [];
  const values = raw instanceof Map ? Array.from(raw.values()) : Object.values(raw);
  return values.map((slot: any) => ({
    id: Number(slot?.id ?? 0),
    scheme: enumName(slot?.scheme),
    purpose: enumName(slot?.purpose),
    pubkeyHex: bytesToHex(slot?.pubkey as Uint8Array),
    active: Boolean(slot?.active),
    createdS: Number(slot?.created_s ?? 0),
  })).sort((a, b) => a.id - b.id);
}

/**
 * Reads a balance from the SAC the pot is denominated in. The vault contract
 * itself holds the token through the SAC, so no classic trustline is required
 * for the contract address.
 */
export async function readTokenBalance(address: string, sacId: string = XLM_SAC): Promise<bigint> {
  const { Account, Address, Contract, Networks, TransactionBuilder, rpc, scValToNative } = await import("@stellar/stellar-sdk");
  const server = new rpc.Server(RPC_URL);
  const contract = new Contract(sacId);
  const account = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(contract.call("balance", new Address(address).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`balance simulation error: ${(sim as any).error || "unknown error"}`);
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("balance simulation failed");
  return BigInt(String(scValToNative((sim as any).result?.retval) ?? "0"));
}
