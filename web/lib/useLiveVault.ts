"use client";

import { useEffect, useState } from "react";
import { formatDeadlineState } from "./story";

export type LiveVault = {
  ledger?: number;
  periodCap?: string;
  used?: string;
  passportHash?: string;
  deadline?: string;
  deadlinePassed?: boolean;
  error?: string;
};

const DEFAULT_RPC = "https://soroban-testnet.stellar.org";
const PASSPHRASE = "Test SDF Network ; September 2015";

/**
 * Reads the demo vault's current state from testnet with read-only
 * simulations. Nothing is signed or submitted. Returns {} until a contract id
 * is known, then either the state or an `error`.
 */
export function useLiveVault(contractId: string | undefined, rpcUrl?: string): LiveVault {
  const [live, setLive] = useState<LiveVault>({});

  useEffect(() => {
    if (!contractId) return;
    let cancelled = false;
    (async () => {
      try {
        const sdk = await import("@stellar/stellar-sdk");
        const server = new sdk.rpc.Server(rpcUrl || DEFAULT_RPC);
        const latest = await server.getLatestLedger();
        const contract = new sdk.Contract(contractId);
        const account = new sdk.Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
        const simulate = async (fn: string) => {
          const tx = new sdk.TransactionBuilder(account, { fee: "100", networkPassphrase: PASSPHRASE })
            .addOperation(contract.call(fn))
            .setTimeout(30)
            .build();
          const r = await server.simulateTransaction(tx);
          if (sdk.rpc.Api.isSimulationError(r)) throw new Error(`${fn} simulation error: ${r.error}`);
          if (!sdk.rpc.Api.isSimulationSuccess(r)) throw new Error(`${fn} simulation failed`);
          return r.result?.retval;
        };
        const cfg = sdk.scValToNative((await simulate("get_config"))!) as Record<string, unknown>;
        const used = String(sdk.scValToNative((await simulate("get_accumulator"))!));
        let passportHash = "No passport anchored";
        try {
          const native = sdk.scValToNative((await simulate("get_passport"))!) as unknown;
          if (Array.isArray(native) && native[0]) {
            const bytes = native[0] instanceof Uint8Array ? native[0] : Uint8Array.from(native[0] as ArrayLike<number>);
            passportHash = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
          } else {
            passportHash = String(native);
          }
        } catch (e) {
          passportHash = `Error: ${e instanceof Error ? e.message : String(e)}`;
        }
        const deadlineS = Number(cfg.deadline_s ?? 0);
        const closeTime = Number((latest as unknown as { closeTime?: number }).closeTime ?? 0);
        const ds =
          closeTime > 0
            ? formatDeadlineState(deadlineS, closeTime)
            : { text: deadlineS > 0 ? `Deadline unix ${deadlineS} (ledger close time unavailable).` : "Not armed.", passed: false };
        if (cancelled) return;
        setLive({
          ledger: latest.sequence,
          periodCap: String(cfg.per_period_cap ?? "unknown"),
          used,
          passportHash,
          deadline: ds.text,
          deadlinePassed: ds.passed,
        });
      } catch (e) {
        if (!cancelled) setLive({ error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contractId, rpcUrl]);

  return live;
}
