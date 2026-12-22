import { fireEvent, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { saveGuardianPot, type StoredPot } from "@/lib/potStore";

// Shared fixtures for the /app/pot/[id] page tests. vi.mock factories must stay
// in each test file (they are hoisted); everything else lives here.

export const POT_ID = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
export const OTHER_ID = "CDOVPCZB2SH6XPKVHCPSMJY5EYG4DFQBSQIIJODLRVO2765NGEVQ4V2Q";
export const PARENT = "GDDPF6BJRO66VYEIOS4ODEN4RIUWJZTK4DXGBX2VOTLZHZW5TZ22WC5F";
export const GUARDIAN = "GCFQMNQMCLGYM3PBLTDXCM76KXMCUKOGJF2IKPCYOCQIYLFJZDSRASVB";
export const OPS = "GARK2CR6AXDS7KGR7VDBK3UAHWO2SB5GOUGJLCOSOSODJZRQLPLJDRQR";
export const VIEWER_GUARDIAN = "GD2PWXR6WKZJIFQ5SWOCP4SFDHTAEAK3THC7H75IY6MDEVCNVIOBNOV7";
export const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const MISSING_KEYS = "Keys for this pot are not in this browser. Open this pot from the browser where you created it.";

export const POT = {
  contractId: POT_ID,
  perTxCap: BigInt(100000000),
  perPeriodCap: BigInt(300000000),
  periodS: BigInt(86400),
  accumulator: BigInt(0),
  owner: PARENT,
  guardian: GUARDIAN,
  ledger: 6267000,
  closeTime: 1797359140,
};

export function makeStored(contractId: string, overrides: Partial<StoredPot> = {}): StoredPot {
  return {
    version: 1,
    contractId,
    createdAt: "2026-12-15T10:00:00.000Z",
    token: "XLM",
    tokenSacId: XLM_SAC,
    parentPublicKey: PARENT,
    guardianPublicKey: GUARDIAN,
    guardianMlDsaPublicKeyHex: "aa".repeat(1952),
    opsEdPublicKey: OPS,
    mlSlotId: 1,
    parentSecret: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    guardianEdSecret: "SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    guardianMlDsaSecretHex: "cc".repeat(4032),
    opsEdSecret: "SDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
    ...overrides,
  };
}

/** A guardian or member viewing a pot they were invited to (no owner keys). */
export function saveViewerRecord(role: "guardian" | "member", overrides: { slotId?: number | null } = {}) {
  saveGuardianPot({
    potId: POT_ID,
    name: "School fees",
    token: "XLM",
    tokenSacId: XLM_SAC,
    ownerPublicKey: PARENT,
    publicKey: VIEWER_GUARDIAN,
    displayName: role === "guardian" ? "Grace" : "Musa",
    role,
    guardianEdSecret: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    guardianMlDsaSecretHex: "cc".repeat(4032),
    guardianMlDsaPublicKeyHex: "aa".repeat(1952),
    slotId: overrides.slotId === undefined ? 2 : overrides.slotId,
  });
}

export type PendingRow = {
  id: string;
  amount_units: string;
  token: "XLM" | "USDC";
  purpose: string | null;
  requested_by: string;
  status: "pending" | "approved" | "executed" | "rejected";
  approved_by: string | null;
  tx_hash: string | null;
  created_at: string;
  recipient_public_key?: string | null;
  payload_hex?: string | null;
  guardian_ml_sig_hex?: string | null;
  guardian_ml_slot_id?: number | null;
};

export function pendingRow(overrides: Partial<PendingRow> = {}): PendingRow {
  return {
    id: "pending-1",
    amount_units: "150000000",
    token: "XLM",
    purpose: "Term fees",
    requested_by: PARENT,
    status: "pending",
    approved_by: null,
    tx_hash: null,
    created_at: "2026-12-15T12:00:00.000Z",
    recipient_public_key: OPS,
    payload_hex: "ab".repeat(139),
    guardian_ml_sig_hex: null,
    guardian_ml_slot_id: null,
    ...overrides,
  };
}

type RouteResult = { status?: number; body: unknown };
export type FetchCall = { url: string; method: string; body: Record<string, unknown> | null };

/**
 * Stubs global fetch with a tiny router. `routes` maps "METHOD /path-substring"
 * to a response; unmatched GETs of the pot return `details`, anything else is a
 * 404 so an unexpected call fails loudly instead of passing silently.
 */
export function stubFetch(
  routes: Record<string, RouteResult> = {},
  details: { members?: unknown[]; invites?: unknown[]; payments?: unknown[]; pendingPayments?: unknown[] } = {},
) {
  const calls: FetchCall[] = [];
  const impl = async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    const hit = Object.entries(routes).find(([key]) => {
      const [m, fragment] = key.split(" ");
      return m === method && url.includes(fragment);
    });
    const result: RouteResult | undefined =
      hit?.[1] ??
      (method === "GET" && url.endsWith(`/api/pots/${POT_ID}`)
        ? { body: { members: [], invites: [], payments: [], pendingPayments: [], ...details } }
        : undefined);
    const status = result?.status ?? (result ? 200 : 404);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result?.body ?? { error: `Unexpected ${method} ${url}` },
    } as unknown as Response;
  };
  const fetchMock = vi.fn(impl);
  vi.stubGlobal("fetch", fetchMock);
  return {
    calls,
    /** Calls made with the given method whose URL contains `fragment`. */
    callsTo: (method: string, fragment: string) => calls.filter((c) => c.method === method && c.url.includes(fragment)),
  };
}

/**
 * Switches the pot dashboard to another view via its sidebar ("Overview",
 * "Wallet", "Approvals", "Activity", "People" or "Technical"). Waits for the
 * item to exist, because some appear only once data has loaded.
 */
export async function openView(name: string) {
  const nav = await screen.findByRole("navigation", { name: "Pot sections" });
  const item = await within(nav).findByRole("button", { name: new RegExp(`^${name}`) });
  fireEvent.click(item);
}
