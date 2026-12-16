"use client";

// Stellar Wallets Kit (testnet). Loaded on demand when the user connects
// or signs, so the kit code stays out of the initial pot-page bundle.
// The app never holds the user's wallet keys: signing happens in the
// wallet the user picks from the kit's own modal.

import { Networks } from "@creit.tech/stellar-wallets-kit/types";

export const TESTNET_PASSPHRASE = Networks.TESTNET;

type KitModule = typeof import("@creit.tech/stellar-wallets-kit");

let kitPromise: Promise<KitModule["StellarWalletsKit"]> | null = null;

async function loadKit(): Promise<KitModule["StellarWalletsKit"]> {
  if (!kitPromise) {
    kitPromise = (async () => {
      const [{ StellarWalletsKit }, { defaultModules }] = await Promise.all([
        import("@creit.tech/stellar-wallets-kit"),
        import("@creit.tech/stellar-wallets-kit/modules/utils"),
      ]);
      StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
      return StellarWalletsKit;
    })();
  }
  return kitPromise;
}

/** Opens the kit's wallet picker and returns the connected address. */
export async function connectViaKit(): Promise<{ address: string }> {
  const kit = await loadKit();
  const { address } = await kit.authModal();
  return { address };
}

/** Signs a transaction XDR with the connected wallet via the kit. */
export async function signWithKit(txXdr: string, address: string): Promise<string> {
  const kit = await loadKit();
  const { signedTxXdr } = await kit.signTransaction(txXdr, {
    networkPassphrase: TESTNET_PASSPHRASE,
    address,
  });
  return signedTxXdr;
}

/** Disconnects the kit's selected wallet (best effort). */
export async function disconnectKit(): Promise<void> {
  try {
    const kit = await loadKit();
    await kit.disconnect();
  } catch {
    // Nothing connected, or the wallet module is already gone.
  }
}
