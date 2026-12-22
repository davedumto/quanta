import type { TokenSymbol } from "./amounts";

// Typed client for this app's own /api routes (the shared labels-and-index
// database). The chain is the source of truth for money; these calls only
// record names, invites and an index of confirmed payments.
//
// Every failure becomes an ApiError, so callers handle one error type instead
// of hand-rolling `res.ok` / `res.json().catch()` / `instanceof Error` checks.

const REQUEST_TIMEOUT_MS = 15_000;

/**
 * A failed call to our own API. `status` is the HTTP status, or 0 when no HTTP
 * response arrived (network failure or timeout).
 */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "ApiError";
    this.status = status;
  }
}

/** A user-facing message for any thrown value: its own message, else `fallback`. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function request<T>(method: "GET" | "POST", path: string, fallback: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal: controller.signal,
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch (cause) {
    throw controller.signal.aborted
      ? new ApiError("The server took too long to answer. Try again.", 0, cause)
      : new ApiError("Could not reach the server. Check your connection and try again.", 0, cause);
  } finally {
    clearTimeout(timer);
  }

  // `undefined` means the body was not JSON; a JSON `null` is a real (empty) body.
  const parsed: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const serverMessage = (parsed as { error?: unknown } | null | undefined)?.error;
    throw new ApiError(typeof serverMessage === "string" && serverMessage ? serverMessage : fallback, response.status);
  }
  if (parsed === undefined) throw new ApiError(fallback, response.status);
  return parsed as T;
}

// ── Response shapes (snake_case: these are database rows) ────────────────────

export type ApiMember = { public_key: string; role: string; display_name: string; joined_at: string };
export type ApiPayment = {
  tx_hash: string;
  kind: string;
  amount_units: string;
  token: TokenSymbol;
  from_address: string;
  to_address: string | null;
  purpose: string | null;
  funded_by_name: string | null;
  ledger: number;
  confirmed_at: string;
};
export type ApiInvite = { role: string; created_at: string; expires_at: string; status: string };
export type ApiPending = {
  id: string;
  amount_units: string;
  token: TokenSymbol;
  purpose: string | null;
  requested_by: string;
  status: string;
  approved_by: string | null;
  tx_hash: string | null;
  created_at: string;
  recipient_public_key: string | null;
  payload_hex: string | null;
  guardian_ml_sig_hex: string | null;
  guardian_ml_slot_id: number | null;
};
export type ApiPotDetails = {
  members: ApiMember[];
  invites: ApiInvite[];
  payments: ApiPayment[];
  pendingPayments: ApiPending[];
};

// ── Endpoints ────────────────────────────────────────────────────────────────

export type RegisterPotInput = {
  potId: string;
  name: string;
  token: TokenSymbol;
  tokenSacId: string;
  createdAt: string;
  ownerPublicKey: string;
};

/** Adds a pot to the shared index. Pots created before this existed join on first load. */
export function registerPot(input: RegisterPotInput): Promise<{ pot: unknown }> {
  return request("POST", "/api/pots", "Could not register this pot with the shared index.", input);
}

/** Members, invites, indexed payments and pending approvals for a pot. */
export async function getPot(potId: string): Promise<ApiPotDetails> {
  const data = await request<Partial<ApiPotDetails>>(
    "GET",
    `/api/pots/${encodeURIComponent(potId)}`,
    "Could not load this pot from the shared index.",
  );
  return {
    members: data.members ?? [],
    invites: data.invites ?? [],
    payments: data.payments ?? [],
    pendingPayments: data.pendingPayments ?? [],
  };
}

export type ReportPaymentInput = {
  txHash: string;
  potId: string;
  kind: "fund" | "spend";
  purpose?: string | null;
  fundedByName?: string | null;
};

/** The server re-verifies the transaction on Horizon before indexing it. */
export function reportPayment(
  input: ReportPaymentInput,
  fallback = "Payment could not be recorded.",
): Promise<{ payment: ApiPayment; inserted: boolean }> {
  return request("POST", "/api/payments", fallback, input);
}

export type CreateInviteInput = {
  potId: string;
  nonce: string;
  timestamp: number;
  signature: string;
  role: "guardian" | "member";
};

export function createInvite(input: CreateInviteInput): Promise<{ token: string; expiresAt: string; potId: string; role: string }> {
  return request("POST", "/api/invites", "Invite could not be created.", input);
}

export type RequestPendingInput = {
  id: string;
  potId: string;
  amountUnits: string;
  purpose: string | null;
  recipientPublicKey: string;
  payloadHex: string;
  nonce: string;
  timestamp: number;
  signature: string;
};

export function requestPending(input: RequestPendingInput): Promise<{ pending: ApiPending }> {
  return request("POST", "/api/pending-payments", "Could not send this for approval.", input);
}

export type ApprovePendingInput = {
  approverPublicKey: string;
  mlSignatureHex: string;
  mlSlotId: number;
  nonce: string;
  timestamp: number;
  signature: string;
};

export function approvePending(potId: string, pendingId: string, input: ApprovePendingInput): Promise<{ pending: ApiPending }> {
  return request(
    "POST",
    `/api/pots/${encodeURIComponent(potId)}/pending/${encodeURIComponent(pendingId)}/approve`,
    "Approval failed.",
    input,
  );
}

export function markPendingExecuted(potId: string, pendingId: string, txHash: string): Promise<unknown> {
  return request(
    "POST",
    `/api/pots/${encodeURIComponent(potId)}/pending/${encodeURIComponent(pendingId)}/execute`,
    "Could not mark this payment as sent.",
    { txHash },
  );
}
