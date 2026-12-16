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
  /** Display name chosen at creation. Older records have no name. */
  name?: string;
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
  name?: string;
  role?: "owner" | "guardian" | "member";
};

/** A pot joined as guardian, with keys generated on the guardian's device. */
export type GuardianPotRecord = {
  potId: string;
  name: string;
  token: TokenSymbol;
  tokenSacId: string;
  ownerPublicKey: string;
  /** The guardian's own Ed25519 public key on this device. */
  publicKey: string;
  displayName: string;
  role?: "guardian" | "member";
  guardianEdSecret: string;
  guardianMlDsaSecretHex: string;
  guardianMlDsaPublicKeyHex: string;
  slotId: number | null;
};

export const GUARDIAN_STORAGE_PREFIX = "quanta-vault:guardian-pot:v1:";

export function guardianStorageKey(potId: string): string {
  return `${GUARDIAN_STORAGE_PREFIX}${potId}`;
}

export function saveGuardianPot(record: GuardianPotRecord): void {
  const store = storage();
  if (!store) return;
  store.setItem(guardianStorageKey(record.potId), JSON.stringify(record));
}

export function loadGuardianPot(potId: string): GuardianPotRecord | null {
  const store = storage();
  if (!store) return null;
  try {
    const parsed = JSON.parse(store.getItem(guardianStorageKey(potId)) || "null") as GuardianPotRecord | null;
    if (!parsed || typeof parsed !== "object" || parsed.potId !== potId) return null;
    if (typeof parsed.publicKey !== "string" || typeof parsed.guardianEdSecret !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function listGuardianPots(): StoredPotSummary[] {
  const store = storage();
  if (!store) return [];
  const summaries: StoredPotSummary[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !key.startsWith(GUARDIAN_STORAGE_PREFIX)) continue;
    const potId = key.slice(GUARDIAN_STORAGE_PREFIX.length);
    const record = loadGuardianPot(potId);
    if (!record) continue;
    summaries.push({
      contractId: record.potId,
      parentPublicKey: record.ownerPublicKey,
      createdAt: "",
      token: record.token,
      ...(record.name ? { name: record.name } : {}),
      role: record.role ?? "guardian",
    });
  }
  return summaries;
}

/** One recorded money movement for a pot, shown in Recent activity. */
export type PotActivity = {
  id: string;
  label: string;
  /** Integer base units as a string, or null for non-money events. */
  amountUnits: string | null;
  token: TokenSymbol;
  hash: string;
  explorer: string;
  at: string;
  purpose?: string | null;
};

export const ACTIVITY_STORAGE_PREFIX = "quanta-vault:activity:v1:";

export function activityStorageKey(contractId: string): string {
  return `${ACTIVITY_STORAGE_PREFIX}${contractId}`;
}

function isActivityShape(value: unknown): value is PotActivity {
  if (!value || typeof value !== "object") return false;
  const a = value as Record<string, unknown>;
  return (
    typeof a.id === "string" &&
    typeof a.label === "string" &&
    (typeof a.amountUnits === "string" || a.amountUnits === null) &&
    (a.token === "XLM" || a.token === "USDC") &&
    typeof a.hash === "string" &&
    a.hash.length > 0 &&
    typeof a.explorer === "string" &&
    typeof a.at === "string"
  );
}

export function loadActivity(contractId: string): PotActivity[] {
  const store = storage();
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(activityStorageKey(contractId)) || "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isActivityShape).sort((a, b) => b.at.localeCompare(a.at));
  } catch {
    return [];
  }
}

export function appendActivity(contractId: string, entry: Omit<PotActivity, "id"> & { id?: string }): PotActivity[] {
  const store = storage();
  if (!store) return [];
  const full: PotActivity = { ...entry, id: entry.id ?? `${entry.hash}-${entry.at}` };
  const next = [full, ...loadActivity(contractId).filter((a) => a.id !== full.id)];
  store.setItem(activityStorageKey(contractId), JSON.stringify(next));
  return next;
}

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
    const name = typeof parsed.name === "string" && parsed.name.trim().length > 0 ? parsed.name.trim().slice(0, 60) : undefined;
    const token = normalizeToken(parsed.token);
    const tokenSacId =
      typeof parsed.tokenSacId === "string" && parsed.tokenSacId.length > 0
        ? parsed.tokenSacId
        : defaultSacForToken(token);
    return { ...parsed, ...(name ? { name } : {}), token, tokenSacId };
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
      ...(pot.name ? { name: pot.name } : {}),
      role: "owner",
    });
  }
  const owned = summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ownedIds = new Set(owned.map((pot) => pot.contractId));
  return [...owned, ...listGuardianPots().filter((pot) => !ownedIds.has(pot.contractId))];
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
  store.removeItem(activityStorageKey(contractId));
  store.removeItem(guardianStorageKey(contractId));
  return existed;
}
