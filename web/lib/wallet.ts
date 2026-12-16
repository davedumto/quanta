import {
  Account,
  Address,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  type Transaction,
} from "@stellar/stellar-sdk";
import { RPC_URL } from "./stellar";
import type { TokenSymbol } from "./amounts";

export const FREIGHTER_INSTALL_URL = "https://www.freighter.app/";

/** True when the pasted value looks like a Stellar transaction hash. */
export function isValidTxHash(value: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(value.trim());
}

export type WalletFundParams = {
  walletAddress: string;
  potId: string;
  tokenSacId: string;
  amountUnits: bigint;
  /** Current on-chain sequence number for the wallet account. */
  sequenceNumber: string;
};

/**
 * Builds the unsigned SAC transfer transaction a member's wallet signs:
 * `transfer(wallet -> pot, amount)` on the pot's token contract.
 */
export function buildWalletFundTx(params: WalletFundParams): Transaction {
  const account = new Account(params.walletAddress, params.sequenceNumber);
  return new TransactionBuilder(account, { fee: "10000000", networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.invokeContractFunction({
        contract: params.tokenSacId,
        function: "transfer",
        args: [
          Address.fromString(params.walletAddress).toScVal(),
          Address.fromString(params.potId).toScVal(),
          nativeToScVal(params.amountUnits, { type: "i128" }),
        ],
      }),
    )
    .setTimeout(120)
    .build();
}

/** Polls Soroban RPC until the transaction succeeds/fails (or times out). */
export async function pollTxConfirmed(
  hash: string,
  options: {
    timeoutMs?: number;
    intervalMs?: number;
    sleep?: (ms: number) => Promise<void>;
    fetchFn?: typeof fetch;
  } = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const intervalMs = options.intervalMs ?? 2000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const doFetch = options.fetchFn ?? fetch;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(intervalMs);
    const res = await doFetch(RPC_URL, {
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

export type WalletToken = TokenSymbol;
