"use client";

import { useCallback, useRef, useState } from "react";
import { errorMessage, registerPot, type RegisterPotInput } from "./api";

/**
 * Registers a pot with the shared index and remembers a failure so the UI can
 * say so and offer a retry. The pot itself is already on-chain and saved in
 * this browser; only other members' view of it depends on this call.
 */
export function usePotSync() {
  const [failure, setFailure] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const lastInput = useRef<RegisterPotInput | null>(null);

  const sync = useCallback(async (input: RegisterPotInput) => {
    lastInput.current = input;
    setSyncing(true);
    try {
      await registerPot(input);
      setFailure(null);
    } catch (e) {
      setFailure(errorMessage(e, "Could not register this pot with the shared index."));
    } finally {
      setSyncing(false);
    }
  }, []);

  const retry = useCallback(() => {
    if (lastInput.current) void sync(lastInput.current);
  }, [sync]);

  const clear = useCallback(() => {
    lastInput.current = null;
    setFailure(null);
  }, []);

  return { failure, syncing, sync, retry, clear };
}
