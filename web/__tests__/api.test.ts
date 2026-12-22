import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  approvePending,
  createInvite,
  errorMessage,
  getPot,
  markPendingExecuted,
  registerPot,
  reportPayment,
  requestPending,
} from "@/lib/api";

type Reply = { status?: number; body?: unknown; rawBody?: string };

function mockFetch(reply: Reply | (() => Promise<Response>)) {
  const fn = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(async () => {
    if (typeof reply === "function") return reply();
    const status = reply.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (reply.rawBody !== undefined) return JSON.parse(reply.rawBody);
        return reply.body;
      },
    } as unknown as Response;
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const lastCall = (fn: ReturnType<typeof mockFetch>) => {
  const [url, init] = fn.mock.calls.at(-1)!;
  return { url: String(url), init: init ?? {}, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

describe("lib/api", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("request handling", () => {
    it("POSTs JSON with a content-type header and returns the parsed body", async () => {
      const fn = mockFetch({ body: { payment: { tx_hash: "t" }, inserted: true } });

      const result = await reportPayment({ txHash: "a".repeat(64), potId: "C1", kind: "fund", fundedByName: "Ada" });

      expect(result).toEqual({ payment: { tx_hash: "t" }, inserted: true });
      const call = lastCall(fn);
      expect(call.url).toBe("/api/payments");
      expect(call.init.method).toBe("POST");
      expect(call.init.headers).toEqual({ "content-type": "application/json" });
      expect(call.body).toEqual({ txHash: "a".repeat(64), potId: "C1", kind: "fund", fundedByName: "Ada" });
    });

    it("sends a GET with no body and no content-type", async () => {
      const fn = mockFetch({ body: { members: [], invites: [], payments: [], pendingPayments: [] } });

      await getPot("C1");

      const call = lastCall(fn);
      expect(call.init.method ?? "GET").toBe("GET");
      expect(call.init.body).toBeUndefined();
      expect(call.init.headers).toBeUndefined();
    });

    it("throws an ApiError carrying the server's message and status for a non-2xx reply", async () => {
      mockFetch({ status: 422, body: { error: "That transaction is not for this pot." } });

      const error = await reportPayment({ txHash: "x", potId: "C1", kind: "fund" }).catch((e) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error.message).toBe("That transaction is not for this pot.");
      expect(error.status).toBe(422);
    });

    it.each([
      ["a body with no error field", { status: 500, body: {} }],
      ["a non-string error field", { status: 500, body: { error: { code: 7 } } }],
      ["an empty error string", { status: 500, body: { error: "" } }],
      ["a null body", { status: 500, body: null }],
      ["a non-JSON body", { status: 502, rawBody: "<html>Bad gateway</html>" }],
    ])("falls back to the caller's message for %s", async (_label, reply) => {
      mockFetch(reply);

      const error = await requestPending({} as never).catch((e) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error.message).toBe("Could not send this for approval.");
      expect(error.status).toBe(reply.status);
    });

    it("throws an ApiError when a 2xx reply is not valid JSON, instead of returning garbage", async () => {
      mockFetch({ status: 200, rawBody: "not json" });

      const error = await getPot("C1").catch((e) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(200);
      expect(error.message).toBe("Could not load this pot from the shared index.");
    });

    it("turns a network failure into an ApiError with status 0 and keeps the original as the cause", async () => {
      const original = new TypeError("Failed to fetch");
      mockFetch(() => Promise.reject(original));

      const error = await getPot("C1").catch((e) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(0);
      expect(error.message).toMatch(/could not reach the server/i);
      expect(error.cause).toBe(original);
    });

    it("gives up on a hung request instead of waiting forever", async () => {
      vi.useFakeTimers();
      vi.stubGlobal(
        "fetch",
        vi.fn((_url: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
          }),
        ),
      );

      const pending = getPot("C1").catch((e) => e);
      await vi.advanceTimersByTimeAsync(20_000);
      const error = await pending;

      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(0);
      expect(error.message).toMatch(/took too long/i);
    });
  });

  describe("endpoints", () => {
    beforeEach(() => {
      vi.unstubAllGlobals();
    });

    it("reportPayment lets the caller supply the fallback message for a reply with no error text", async () => {
      mockFetch({ status: 500, body: {} });
      const error = await reportPayment({ txHash: "x", potId: "C1", kind: "fund" }, "That transaction could not be verified for this pot.").catch((e) => e);
      expect(error.message).toBe("That transaction could not be verified for this pot.");
    });

    it("getPot encodes the pot id into the path", async () => {
      const fn = mockFetch({ body: {} });
      await getPot("C/1 ?x");
      expect(lastCall(fn).url).toBe("/api/pots/C%2F1%20%3Fx");
    });

    it("getPot fills in missing lists so callers never see undefined", async () => {
      mockFetch({ body: { members: [{ public_key: "G1" }] } });
      const details = await getPot("C1");
      expect(details).toEqual({ members: [{ public_key: "G1" }], invites: [], payments: [], pendingPayments: [] });
    });

    it("getPot surfaces a 404 as an ApiError with status 404", async () => {
      mockFetch({ status: 404, body: { error: "Pot not found." } });
      const error = await getPot("C1").catch((e) => e);
      expect(error.status).toBe(404);
      expect(error.message).toBe("Pot not found.");
    });

    it("registerPot posts the pot record", async () => {
      const fn = mockFetch({ body: { pot: {} } });
      await registerPot({ potId: "C1", name: "School", token: "XLM", tokenSacId: "CS", createdAt: "2026-12-15T10:00:00.000Z", ownerPublicKey: "G1" });
      expect(lastCall(fn).url).toBe("/api/pots");
      expect(lastCall(fn).body).toMatchObject({ potId: "C1", name: "School", token: "XLM", ownerPublicKey: "G1" });
    });

    it("createInvite posts the signed request and returns the one-time token", async () => {
      const fn = mockFetch({ body: { token: "tok", expiresAt: "2026-12-22T00:00:00.000Z", potId: "C1", role: "guardian" } });
      const invite = await createInvite({ potId: "C1", nonce: "n", timestamp: 1, signature: "sig", role: "guardian" });
      expect(invite.token).toBe("tok");
      expect(lastCall(fn).url).toBe("/api/invites");
      expect(lastCall(fn).body).toEqual({ potId: "C1", nonce: "n", timestamp: 1, signature: "sig", role: "guardian" });
    });

    it("approvePending and markPendingExecuted use the pot and pending ids in the path", async () => {
      const fn = mockFetch({ body: { pending: { id: "p1", status: "approved" } } });
      await approvePending("C1", "p1", { approverPublicKey: "G1", mlSignatureHex: "0a", mlSlotId: 2, nonce: "n", timestamp: 1, signature: "s" });
      expect(lastCall(fn).url).toBe("/api/pots/C1/pending/p1/approve");
      expect(lastCall(fn).body).toMatchObject({ mlSignatureHex: "0a", mlSlotId: 2 });

      await markPendingExecuted("C1", "p1", "f".repeat(64));
      expect(lastCall(fn).url).toBe("/api/pots/C1/pending/p1/execute");
      expect(lastCall(fn).body).toEqual({ txHash: "f".repeat(64) });
    });
  });

  describe("errorMessage", () => {
    it("uses an Error's message, otherwise the fallback", () => {
      expect(errorMessage(new Error("boom"), "fallback")).toBe("boom");
      expect(errorMessage(new ApiError("api says no", 400), "fallback")).toBe("api says no");
      expect(errorMessage("a string", "fallback")).toBe("fallback");
      expect(errorMessage(undefined, "fallback")).toBe("fallback");
      expect(errorMessage(new Error(""), "fallback")).toBe("fallback");
    });
  });
});
