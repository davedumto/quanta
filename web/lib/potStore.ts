// Pots created in this browser. Each record is stored under its own
// localStorage key derived from the contract ID, so clearing one pot never
// touches another. Secrets never leave this browser.

import type { TokenSymbol } from "./amounts";
import { USDC_SAC, XLM_SAC } from "./stellar";

export const POT_STORAGE_PREFIX = "quanta-vault:pot:v1:";

export const POT_KEYS_WARNING =
  "Your pot's keys are stored in this browser only. If you clear browser data, you lose access to this pot.";

export const DEFAULT_TOKEN: TokenSymbol = "XLM";

export function defaultSacForToken(token: TokenSymbol): string {
  return token === "USDC" ? USDC_SAC : XLM_SAC;
}

export type StoredPot = {
  version: 1;
  contractId: string;
  createdAt: string;
  /** Token chosen at creation. Records written before USDC existed read as XLM. */
  token: TokenSymbol;
  /** SAC contract ID used for balance reads, funding and spends. */
  tokenSacId: string;
  parentPublicKey: string;
  guardianPublicKey: string;
  guardianMlDsaPublicKeyHex: string;
  opsEdPublicKey: string;
  mlSlotId: number;
  parentSecret: string;
  guardianEdSecret: string;
  guardianMlDsaSecretHex: string;
  opsEdSecret: string;
};

export type StoredPotSummary = {
  contractId: string;
  parentPublicKey: string;
  createdAt: string;
  token: TokenSymbol;
};

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function potStorageKey(contractId: string): string {
  return `${POT_STORAGE_PREFIX}${contractId}`;
}

function isStoredPotShape(value: unknown): value is Omit<StoredPot, "token" | "tokenSacId"> & {
  token?: unknown;
  tokenSacId?: unknown;
} {
  if (!value || typeof value !== "object") return false;
  const pot = value as Record<string, unknown>;
  return (
    pot.version === 1 &&
    typeof pot.contractId === "string" &&
    pot.contractId.length > 0 &&
    typeof pot.createdAt === "string" &&
    typeof pot.parentPublicKey === "string" &&
    typeof pot.guardianPublicKey === "string" &&
    typeof pot.guardianMlDsaPublicKeyHex === "string" &&
    typeof pot.opsEdPublicKey === "string" &&
    typeof pot.mlSlotId === "number" &&
    typeof pot.parentSecret === "string" &&
    pot.parentSecret.length > 0 &&
    typeof pot.guardianEdSecret === "string" &&
    pot.guardianEdSecret.length > 0 &&
    typeof pot.guardianMlDsaSecretHex === "string" &&
    pot.guardianMlDsaSecretHex.length > 0 &&
    typeof pot.opsEdSecret === "string" &&
    pot.opsEdSecret.length > 0
  );
}

function normalizeToken(value: unknown): TokenSymbol {
  return value === "USDC" ? "USDC" : "XLM";
}

function parsePot(raw: string | null, contractId: string): StoredPot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPotShape(parsed)) return null;
    if (parsed.contractId !== contractId) return null;
    const token = normalizeToken(parsed.token);
    const tokenSacId =
      typeof parsed.tokenSacId === "string" && parsed.tokenSacId.length > 0
        ? parsed.tokenSacId
        : defaultSacForToken(token);
    return { ...parsed, token, tokenSacId };
  } catch {
    return null;
  }
}

export function savePot(pot: StoredPot): void {
  const store = storage();
  if (!store) return;
  store.setItem(potStorageKey(pot.contractId), JSON.stringify(pot));
}

export function loadPot(contractId: string): StoredPot | null {
  const store = storage();
  if (!store) return null;
  return parsePot(store.getItem(potStorageKey(contractId)), contractId);
}

export function hasPot(contractId: string): boolean {
  return loadPot(contractId) !== null;
}

export function listPots(): StoredPotSummary[] {
  const store = storage();
  if (!store) return [];
  const summaries: StoredPotSummary[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !key.startsWith(POT_STORAGE_PREFIX)) continue;
    const contractId = key.slice(POT_STORAGE_PREFIX.length);
    const pot = parsePot(store.getItem(key), contractId);
    if (!pot) continue;
    summaries.push({
      contractId: pot.contractId,
      parentPublicKey: pot.parentPublicKey,
      createdAt: pot.createdAt,
      token: pot.token,
    });
  }
  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Removes the keys for exactly one pot. Returns true when a record was removed.
 */
export function clearPot(contractId: string): boolean {
  const store = storage();
  if (!store) return false;
  const key = potStorageKey(contractId);
  const existed = store.getItem(key) !== null;
  store.removeItem(key);
  return existed;
}
