"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { balanceKey, createBalanceLoader, type BalanceLoader } from "./balanceLoader";
import { readTokenBalance } from "./readPot";

export type BalanceTarget = { address: string; sacId: string };

export type BalanceState =
  | { status: "loading" }
  | { status: "ready"; value: bigint }
  | { status: "error"; message: string };

/**
 * The app-wide loader. It lives at module level so its short cache survives
 * navigating from the pot list to a pot and back.
 */
export const balanceLoader: BalanceLoader = createBalanceLoader({ read: readTokenBalance });

const LOADING: BalanceState = { status: "loading" };

/** The state for one target, treating "not requested yet" as loading. */
export function balanceStateFor(states: Record<string, BalanceState>, target: BalanceTarget): BalanceState {
  return states[balanceKey(target.address, target.sacId)] ?? LOADING;
}

/**
 * Loads token balances for several pots at once: bounded concurrency, shared
 * reads and a short cache (see balanceLoader). A fresh cached value is returned
 * on the very first render, so coming back to the list does not flash "…".
 */
export function useBalances(
  targets: BalanceTarget[],
  loader: BalanceLoader = balanceLoader,
): { states: Record<string, BalanceState>; retry: (target: BalanceTarget) => void } {
  // Callers usually build `targets` fresh on every render, so the effect is keyed
  // on a string of the keys instead of the array. Addresses and token contract IDs
  // never contain ":" or "|", so it is safe to split back apart.
  const signature = targets.map((t) => balanceKey(t.address, t.sacId)).join("|");
  const [results, setResults] = useState<Record<string, BalanceState>>({});
  const alive = useRef(true);

  const load = useCallback(
    (address: string, sacId: string, isCancelled: () => boolean) => {
      const key = balanceKey(address, sacId);
      loader.load(address, sacId).then(
        (value) => {
          if (!isCancelled()) setResults((prev) => ({ ...prev, [key]: { status: "ready", value } }));
        },
        () => {
          // The raw RPC message is jargon; the card only needs to say it failed.
          if (!isCancelled()) setResults((prev) => ({ ...prev, [key]: { status: "error", message: "Balance not available." } }));
        },
      );
    },
    [loader],
  );

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    for (const key of signature ? signature.split("|") : []) {
      const [address, sacId] = key.split(":");
      load(address, sacId, () => cancelled);
    }
    return () => {
      cancelled = true;
    };
  }, [signature, load]);

  const retry = useCallback(
    (target: BalanceTarget) => {
      loader.invalidate(target.address, target.sacId);
      setResults((prev) => ({ ...prev, [balanceKey(target.address, target.sacId)]: LOADING }));
      load(target.address, target.sacId, () => !alive.current);
    },
    [loader, load],
  );

  const states: Record<string, BalanceState> = {};
  for (const target of targets) {
    const key = balanceKey(target.address, target.sacId);
    const cached = loader.peek(target.address, target.sacId);
    states[key] = results[key] ?? (cached === undefined ? LOADING : { status: "ready", value: cached });
  }
  return { states, retry };
}
