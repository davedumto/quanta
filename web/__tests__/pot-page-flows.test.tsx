import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { savePot } from "@/lib/potStore";
import type { ActionResult } from "@/lib/potActions";
import {
  OPS,
  POT,
  POT_ID,
  VIEWER_GUARDIAN,
  makeStored,
  openView,
  pendingRow,
  saveViewerRecord,
  stubFetch,
} from "./support/pot-fixtures";

// Characterization tests for the money-moving flows on /app/pot/[id]: fund, pay,
// request guardian approval, approve, execute. They query by role and accessible
// name (not class names) so they keep passing through the visual revamp and the
// page split. potActions (which build and submit real transactions) are mocked;
// everything the page itself does around them is real.

const { readPotStateMock, readKeySlotsMock, readTokenBalanceMock, fundPotMock, paySchoolFeesMock, mlSignMock } = vi.hoisted(() => ({
  readPotStateMock: vi.fn(),
  readKeySlotsMock: vi.fn(),
  readTokenBalanceMock: vi.fn(),
  fundPotMock: vi.fn(),
  paySchoolFeesMock: vi.fn(),
  mlSignMock: vi.fn(),
}));

vi.mock("lottie-react", () => ({ Lottie: () => <span data-testid="tick-animation" /> }));

vi.mock("../lib/walletKit", () => ({
  connectViaKit: async () => ({ address: "GB76LEPO74WQPEMIIWFFB3AAEOCYZRFQ6TRQZ565RBUS2B27QSHMJXYV" }),
  signWithKit: async () => "AAAA",
  disconnectKit: async () => {},
  TESTNET_PASSPHRASE: "Test SDF Network ; September 2015",
}));

vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const actual = (await importOriginal()) as unknown as typeof import("@stellar/stellar-sdk");
  return {
    ...actual,
    Keypair: {
      ...actual.Keypair,
      // Class statics are not enumerable, so the spread above drops random().
      random: () => ({
        publicKey: () => "GARK2CR6AXDS7KGR7VDBK3UAHWO2SB5GOUGJLCOSOSODJZRQLPLJDRQR",
        secret: () => "S" + "A".repeat(55),
      }),
      fromSecret: (() => ({
        publicKey: () => "GA5O3WVZJSKKLJJ2K32E4UA4VCT5A7QIMLKH4WP4L6IKUEUVFDY4HCAM",
        sign: () => new Uint8Array(64).fill(3),
      })) as unknown as (typeof actual.Keypair)["fromSecret"],
    },
  };
});

vi.mock("../lib/readPot", () => ({
  readPotState: (...args: unknown[]) => readPotStateMock(...args),
  readKeySlots: (...args: unknown[]) => readKeySlotsMock(...args),
  readTokenBalance: (...args: unknown[]) => readTokenBalanceMock(...args),
}));

vi.mock("../lib/potActions", async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import("../lib/potActions");
  return {
    ...actual,
    fundPot: (...args: unknown[]) => fundPotMock(...args),
    paySchoolFees: (...args: unknown[]) => paySchoolFeesMock(...args),
  };
});

// A real ML-DSA-65 signature needs a real key; what matters here is that the
// page signs the stored payload with the guardian's slot and posts the result.
vi.mock("@noble/post-quantum/ml-dsa", () => ({ ml_dsa65: { sign: (...args: unknown[]) => mlSignMock(...args) } }));

vi.mock("next/navigation", () => ({ useParams: () => ({ id: POT_ID }) }));

import PotPage from "../app/app/pot/[id]/page";

const TX = "f".repeat(64);
const success = (overrides: Partial<ActionResult> = {}): ActionResult => ({
  status: "SUCCESS",
  submitted: true,
  hash: TX,
  explorer: `https://stellar.expert/explorer/testnet/tx/${TX}`,
  ...overrides,
});

const amountInput = () => screen.getByLabelText(/Amount \(XLM\)/i) as HTMLInputElement;
const confirm = () => screen.getByRole("button", { name: "Confirm and send" });

async function openOwnerPot() {
  savePot(makeStored(POT_ID, { name: "School fees" }));
  readPotStateMock.mockResolvedValue(POT);
  render(<PotPage />);
  // Wait for the on-chain read so cap-dependent UI (over-limit warning) is ready.
  await screen.findByText(/limit in the last 24 hours:/i);
}

import { balanceLoader } from "@/lib/useBalances";

describe("/app/pot/[id] money flows", () => {
  beforeEach(() => {
    for (const mock of [readPotStateMock, readKeySlotsMock, readTokenBalanceMock, fundPotMock, paySchoolFeesMock, mlSignMock]) mock.mockReset();
    readKeySlotsMock.mockResolvedValue([]);
    readTokenBalanceMock.mockResolvedValue(BigInt(200000000));
    mlSignMock.mockReturnValue(new Uint8Array([1, 2, 3]));
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears the pot list's cached balances when the owner leaves the page, so the list never shows a pre-payment figure", async () => {
    stubFetch();
    balanceLoader.invalidateAll();
    await balanceLoader.load("CLISTED", "S"); // as if the list had just loaded this pot
    expect(balanceLoader.peek("CLISTED", "S")).toBe(BigInt(200000000));

    savePot(makeStored(POT_ID, { name: "School fees" }));
    readPotStateMock.mockResolvedValue(POT);
    const { unmount } = render(<PotPage />);
    await screen.findByText(/limit in the last 24 hours:/i);
    unmount();

    expect(balanceLoader.peek("CLISTED", "S")).toBeUndefined();
  });

  describe("owner adds money", () => {
    it("sends the typed amount, reports the payment to the shared index, closes the panel and shows the receipt", async () => {
      const api = stubFetch({ "POST /api/payments": { body: { inserted: true } } });
      fundPotMock.mockResolvedValue(success({ balance: BigInt(400000000) }));
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Add money from this browser" }));
      fireEvent.change(amountInput(), { target: { value: "20" } });
      fireEvent.click(confirm());

      expect(await screen.findByText(/Added money — done\./)).toBeTruthy();
      expect(fundPotMock).toHaveBeenCalledTimes(1);
      expect(fundPotMock).toHaveBeenCalledWith(
        expect.objectContaining({ contractId: POT_ID, token: "XLM", amountUnits: BigInt(200000000) }),
      );
      await waitFor(() => expect(api.callsTo("POST", "/api/payments")).toHaveLength(1));
      expect(api.callsTo("POST", "/api/payments")[0].body).toMatchObject({ txHash: TX, potId: POT_ID, kind: "fund" });
      expect(screen.getByRole("link", { name: "View transaction on explorer" }).getAttribute("href")).toContain(TX);
      await waitFor(() => expect(screen.queryByLabelText(/Amount \(XLM\)/i)).toBeNull());
    });

    it("keeps the panel open, shows the failure and writes nothing to the index when the transaction fails", async () => {
      const api = stubFetch();
      fundPotMock.mockResolvedValue({ status: "FAILED", submitted: false, error: "Simulation failed: insufficient balance" } satisfies ActionResult);
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Add money from this browser" }));
      fireEvent.change(amountInput(), { target: { value: "20" } });
      fireEvent.click(confirm());

      expect(await screen.findByText(/Added money — stopped before sending\. Simulation failed: insufficient balance/)).toBeTruthy();
      expect(amountInput().value).toBe("20");
      expect(api.callsTo("POST", "/api/payments")).toHaveLength(0);
    });

    it("does nothing when the amount is invalid, even if Confirm is somehow triggered", async () => {
      stubFetch();
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Add money from this browser" }));
      fireEvent.change(amountInput(), { target: { value: "1.00000001" } });

      expect((confirm() as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(confirm());
      expect(fundPotMock).not.toHaveBeenCalled();
    });
  });

  describe("owner pays under the per-payment limit", () => {
    it("pays directly with the owner and ops keys, then records the spend with its purpose", async () => {
      const api = stubFetch({ "POST /api/payments": { body: { inserted: true } } });
      paySchoolFeesMock.mockResolvedValue(success({ accumulator: BigInt(50000000) }));
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Pay school fees" }));
      fireEvent.change(screen.getByLabelText(/What is this payment for/i), { target: { value: "  Term 1  " } });
      fireEvent.change(amountInput(), { target: { value: "5" } });
      fireEvent.click(confirm());

      expect(await screen.findByText(/Paid school fees — done\./)).toBeTruthy();
      expect(paySchoolFeesMock).toHaveBeenCalledWith(
        expect.objectContaining({ contractId: POT_ID, amountUnits: BigInt(50000000), mlSlotId: 1, token: "XLM" }),
      );
      await waitFor(() => expect(api.callsTo("POST", "/api/payments")).toHaveLength(1));
      expect(api.callsTo("POST", "/api/payments")[0].body).toMatchObject({ txHash: TX, kind: "spend", purpose: "Term 1" });
      expect(api.callsTo("POST", "/api/pending-payments")).toHaveLength(0);
    });

    it("shows the failure and records nothing when the payment is rejected", async () => {
      const api = stubFetch();
      paySchoolFeesMock.mockResolvedValue({ status: "FAILED", submitted: true, hash: TX, error: "Error(Contract, #3)" } satisfies ActionResult);
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Pay school fees" }));
      fireEvent.change(amountInput(), { target: { value: "5" } });
      fireEvent.click(confirm());

      expect(await screen.findByText(/Paid school fees — something went wrong\. Error\(Contract, #3\)/)).toBeTruthy();
      expect(api.callsTo("POST", "/api/payments")).toHaveLength(0);
    });
  });

  describe("owner pays over the per-payment limit (guardian approval)", () => {
    it("signs a request, sends it for approval and keeps the throwaway recipient key on this device only", async () => {
      const api = stubFetch({ "POST /api/pending-payments": { status: 201, body: { pending: { id: "x" } } } });
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Pay school fees" }));
      fireEvent.change(screen.getByLabelText(/What is this payment for/i), { target: { value: "Term fees" } });
      fireEvent.change(amountInput(), { target: { value: "15" } });
      expect(screen.getByText(/Over 10 XLM needs your guardian's approval/i)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Send for approval" }));

      expect(await screen.findByText("Sent to your guardian for approval. Nothing has been paid yet.")).toBeTruthy();
      expect(paySchoolFeesMock).not.toHaveBeenCalled();

      const [request] = api.callsTo("POST", "/api/pending-payments");
      expect(request.body).toMatchObject({ potId: POT_ID, amountUnits: "150000000", purpose: "Term fees" });
      expect((request.body!.payloadHex as string).length).toBe(139 * 2);
      expect(typeof request.body!.signature).toBe("string");
      expect(typeof request.body!.nonce).toBe("string");
      expect(typeof request.body!.timestamp).toBeDefined();

      const stored = window.localStorage.getItem(`quanta-vault:pending-recipient:v1:${request.body!.id}`);
      expect(stored).toBe("S" + "A".repeat(55));
      expect(JSON.stringify(request.body)).not.toContain(stored!);
    });

    it("shows the server's reason and stores no recipient key when the request is refused", async () => {
      stubFetch({ "POST /api/pending-payments": { status: 403, body: { error: "Only the pot owner can request this." } } });
      await openOwnerPot();

      fireEvent.click(await screen.findByRole("button", { name: "Pay school fees" }));
      fireEvent.change(amountInput(), { target: { value: "15" } });
      fireEvent.click(screen.getByRole("button", { name: "Send for approval" }));

      const alert = await screen.findByText("Only the pot owner can request this.");
      expect(alert.getAttribute("role")).toBe("alert");
      expect(amountInput().value).toBe("15");
      expect(window.localStorage.length).toBeGreaterThan(0); // the pot record itself
      expect(Object.keys(window.localStorage).some((key) => key.includes("pending-recipient"))).toBe(false);
    });
  });

  describe("guardian approves a waiting payment", () => {
    function openGuardianPot(pending = pendingRow(), slotId: number | null = 2) {
      saveViewerRecord("guardian", { slotId });
      readPotStateMock.mockResolvedValue(POT);
      const api = stubFetch(
        { "POST /approve": { body: { pending: { id: pending.id, status: "approved" } } } },
        { members: [{ public_key: VIEWER_GUARDIAN, role: "guardian", display_name: "Grace", joined_at: "2026-12-15T12:00:00.000Z" }], pendingPayments: [pending] },
      );
      render(<PotPage />);
      return api;
    }

    it("signs the stored payload with the guardian's post-quantum key and posts the signature with the slot id", async () => {
      const api = openGuardianPot();
      await openView("Approvals");

      fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

      await waitFor(() => expect(api.callsTo("POST", "/approve")).toHaveLength(1));
      const [call] = api.callsTo("POST", "/approve");
      expect(call.url).toBe(`/api/pots/${POT_ID}/pending/pending-1/approve`);
      expect(call.body).toMatchObject({ approverPublicKey: VIEWER_GUARDIAN, mlSignatureHex: "010203", mlSlotId: 2 });
      expect(typeof call.body!.signature).toBe("string");

      const [, signedPayload, context] = mlSignMock.mock.calls[0];
      expect(signedPayload).toHaveLength(139);
      expect(new TextDecoder().decode(context as Uint8Array)).toBe("QuantaVault:v1:spend");
    });

    it("tells the guardian why, and re-enables Approve, when the server refuses the approval", async () => {
      openGuardianPot();
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: unknown, init?: RequestInit) =>
          init?.method === "POST"
            ? ({ ok: false, status: 409, json: async () => ({ error: "This payment was already approved." }) } as unknown as Response)
            : ({ ok: true, status: 200, json: async () => ({ members: [], invites: [], payments: [], pendingPayments: [pendingRow()] }) } as unknown as Response),
        ),
      );

      await openView("Approvals");
      fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

      await waitFor(() => expect(mlSignMock).toHaveBeenCalledTimes(1));
      expect(await screen.findByText("This payment was already approved.")).toBeTruthy();
      expect((screen.getByRole("button", { name: "Approve" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("tells the guardian, and signs and posts nothing, before their key has been added to the vault", async () => {
      const api = openGuardianPot(pendingRow(), null);
      await openView("Approvals");

      fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

      expect(await screen.findByText("Your key is not in the vault yet. Add it first, then approve payments.")).toBeTruthy();
      expect(mlSignMock).not.toHaveBeenCalled();
      expect(api.callsTo("POST", "/approve")).toHaveLength(0);
    });

    it("tells the guardian, and signs and posts nothing, for a request that has no stored payload", async () => {
      const api = openGuardianPot(pendingRow({ payload_hex: null }));
      await openView("Approvals");

      fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

      expect(await screen.findByText("This payment has no stored payload to sign.")).toBeTruthy();
      expect(mlSignMock).not.toHaveBeenCalled();
      expect(api.callsTo("POST", "/approve")).toHaveLength(0);
    });
  });

  describe("owner sends an approved payment", () => {
    const approved = () =>
      pendingRow({
        status: "approved",
        approved_by: VIEWER_GUARDIAN,
        guardian_ml_sig_hex: "0a".repeat(8),
        guardian_ml_slot_id: 2,
      });

    async function openOwnerWithApproved() {
      savePot(makeStored(POT_ID, { name: "School fees" }));
      readPotStateMock.mockResolvedValue(POT);
      const api = stubFetch(
        {
          "POST /api/payments": { body: { inserted: true } },
          "POST /execute": { body: { ok: true } },
        },
        { pendingPayments: [approved()] },
      );
      render(<PotPage />);
      return api;
    }

    it("sends it with the guardian's signature, then records the spend and marks the request executed", async () => {
      paySchoolFeesMock.mockResolvedValue(success());
      const api = await openOwnerWithApproved();

      await openView("Approvals");
      fireEvent.click(await screen.findByRole("button", { name: "Send payment" }));

      // Sending jumps to the overview, where the receipt is shown.
      expect(await screen.findByText(/Paid school fees — done\./)).toBeTruthy();
      expect(paySchoolFeesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          contractId: POT_ID,
          amountUnits: BigInt(150000000),
          recipientPublicKey: OPS,
          mlSignature: { slotId: 2, signature: new Uint8Array(8).fill(0x0a) },
        }),
      );
      expect((paySchoolFeesMock.mock.calls[0][0] as { spendPayload: Uint8Array }).spendPayload).toHaveLength(139);

      await waitFor(() => expect(api.callsTo("POST", "/execute")).toHaveLength(1));
      expect(api.callsTo("POST", "/execute")[0].url).toBe(`/api/pots/${POT_ID}/pending/pending-1/execute`);
      expect(api.callsTo("POST", "/execute")[0].body).toEqual({ txHash: TX });
      expect(api.callsTo("POST", "/api/payments")[0].body).toMatchObject({ txHash: TX, kind: "spend", purpose: "Term fees" });
    });

    it("shows the failure and leaves the request approved when the transaction fails", async () => {
      paySchoolFeesMock.mockResolvedValue({ status: "FAILED", submitted: true, hash: TX, error: "NonceUsed" } satisfies ActionResult);
      const api = await openOwnerWithApproved();

      await openView("Approvals");
      fireEvent.click(await screen.findByRole("button", { name: "Send payment" }));

      expect(await screen.findByText(/Paid school fees — something went wrong\. NonceUsed/)).toBeTruthy();
      expect(api.callsTo("POST", "/execute")).toHaveLength(0);
      expect(api.callsTo("POST", "/api/payments")).toHaveLength(0);
      await openView("Approvals");
      expect((screen.getByRole("button", { name: "Send payment" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("hides the Send payment button from a guardian", async () => {
      saveViewerRecord("guardian");
      readPotStateMock.mockResolvedValue(POT);
      stubFetch({}, { pendingPayments: [approved()] });
      render(<PotPage />);

      await openView("Approvals");
      const list = await screen.findByText(/Approved — ready to send/);
      expect(within(list.closest("li")!).queryByRole("button", { name: "Send payment" })).toBeNull();
    });

    it("tells the owner why when an approved request has no guardian signature", async () => {
      savePot(makeStored(POT_ID, { name: "School fees" }));
      readPotStateMock.mockResolvedValue(POT);
      const api = stubFetch(
        { "POST /api/payments": { body: { inserted: true } }, "POST /execute": { body: { ok: true } } },
        {
          pendingPayments: [
            pendingRow({ status: "approved", approved_by: VIEWER_GUARDIAN, guardian_ml_sig_hex: null, guardian_ml_slot_id: null }),
          ],
        },
      );
      render(<PotPage />);

      await openView("Approvals");
      fireEvent.click(await screen.findByRole("button", { name: "Send payment" }));

      expect(await screen.findByText(/This payment has no guardian signature yet\./)).toBeTruthy();
      expect(paySchoolFeesMock).not.toHaveBeenCalled();
      expect(api.callsTo("POST", "/execute")).toHaveLength(0);
      await openView("Approvals");
      expect((screen.getByRole("button", { name: "Send payment" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("tells the owner when sending throws and leaves the request approved", async () => {
      paySchoolFeesMock.mockRejectedValue(new Error("RPC unreachable"));
      const api = await openOwnerWithApproved();

      await openView("Approvals");
      fireEvent.click(await screen.findByRole("button", { name: "Send payment" }));

      expect(await screen.findByText(/RPC unreachable/)).toBeTruthy();
      expect(api.callsTo("POST", "/execute")).toHaveLength(0);
      await openView("Approvals");
      expect((screen.getByRole("button", { name: "Send payment" }) as HTMLButtonElement).disabled).toBe(false);
    });
  });

  describe("shared index sync", () => {
    it("tells the owner the pot is saved on-chain but not synced, and retries on request", async () => {
      savePot(makeStored(POT_ID, { name: "School fees" }));
      readPotStateMock.mockResolvedValue(POT);
      const api = stubFetch({ "POST /api/pots": { status: 500, body: { error: "Index is down" } } });
      render(<PotPage />);

      expect(await screen.findByText("Saved on-chain, not synced")).toBeTruthy();
      expect(screen.getByText(/Index is down/)).toBeTruthy();
      expect(api.callsTo("POST", "/api/pots")).toHaveLength(1);

      fireEvent.click(screen.getByRole("button", { name: "Retry sync" }));
      await waitFor(() => expect(api.callsTo("POST", "/api/pots")).toHaveLength(2));
    });
  });
});
