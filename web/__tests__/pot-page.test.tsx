import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveGuardianPot, savePot, loadPot, type StoredPot } from "@/lib/potStore";

const { readPotStateMock, readKeySlotsMock, readTokenBalanceMock, navMock } = vi.hoisted(() => ({
  readPotStateMock: vi.fn(),
  readKeySlotsMock: vi.fn(),
  readTokenBalanceMock: vi.fn(),
  navMock: { id: "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT" },
}));

vi.mock("lottie-react", () => ({
  Lottie: () => <span data-testid="tick-animation" />,
}));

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

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: navMock.id }),
}));

import PotPage from "../app/app/pot/[id]/page";

const POT_ID = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
const OTHER_ID = "CDOVPCZB2SH6XPKVHCPSMJY5EYG4DFQBSQIIJODLRVO2765NGEVQ4V2Q";
const PARENT = "GDDPF6BJRO66VYEIOS4ODEN4RIUWJZTK4DXGBX2VOTLZHZW5TZ22WC5F";
const GUARDIAN = "GCFQMNQMCLGYM3PBLTDXCM76KXMCUKOGJF2IKPCYOCQIYLFJZDSRASVB";
const OPS = "GARK2CR6AXDS7KGR7VDBK3UAHWO2SB5GOUGJLCOSOSODJZRQLPLJDRQR";

const POT = {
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

function makeStored(contractId: string, overrides: Partial<StoredPot> = {}): StoredPot {
  return {
    version: 1,
    contractId,
    createdAt: "2026-12-15T10:00:00.000Z",
    token: "XLM",
    tokenSacId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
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

const MISSING_KEYS = "Keys for this pot are not in this browser. Open this pot from the browser where you created it.";

describe("/app/pot/[id]", () => {
  beforeEach(() => {
    navMock.id = POT_ID;
    readPotStateMock.mockReset();
    readKeySlotsMock.mockReset();
    readTokenBalanceMock.mockReset();
    readKeySlotsMock.mockResolvedValue([]);
    readTokenBalanceMock.mockResolvedValue(BigInt(200000000));
    window.localStorage.clear();
  });

  it("shows the monthly limit meter with readable numbers and the missing-keys message when this browser has no keys", async () => {
    readPotStateMock.mockResolvedValue({ ...POT, accumulator: BigInt(150000000) });
    render(<PotPage />);

    await waitFor(() => expect(screen.getByText(/limit in the last 24 hours:/i)).toBeTruthy());
    // No pot record in this browser, so the app cannot know the token; it
    // shows plain token units instead of guessing, and never raw stroops.
    expect(screen.getByText(/15 token units of 30 token units used in the last 24 hours/i)).toBeTruthy();
    const meter = screen.getByRole("progressbar", { name: /limit used in the last 24 hours/i });
    expect(meter.getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /add money/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /pay school fees/i })).toBeNull();
    expect(document.body.textContent).not.toContain("stroops");
    expect(screen.getAllByText("Testnet only. Not audited. No real funds held.").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Exit pot" }).getAttribute("href")).toBe("/app");
  });

  it("shows the real error when the testnet read fails", async () => {
    readPotStateMock.mockRejectedValue(new Error("RPC timeout: getLedgerEntries failed"));
    render(<PotPage />);
    await waitFor(() => {
      expect(screen.getByText(/RPC timeout: getLedgerEntries failed/i)).toBeTruthy();
    });
    expect(screen.queryByText(/limit in the last 24 hours:/i)).toBeNull();
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
  });

  it("shows the pot name, token, readable balance, actions, members and invite link when keys are in this browser", async () => {
    savePot(makeStored(POT_ID, { name: "School fees" }));
    const inviteFetch = vi.fn(async (url: string) => {
      const body = url.includes("/api/invites")
        ? { token: "test-token-123", expiresAt: "2026-12-22T00:00:00.000Z" }
        : {
            pot: {},
            members: [{ public_key: "GD2PWXR6WKZJIFQ5SWOCP4SFDHTAEAK3THC7H75IY6MDEVCNVIOBNOV7", role: "guardian", display_name: "Ada", joined_at: "2026-12-15T12:00:00.000Z" }],
            invites: [],
            payments: [],
          };
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    });
    vi.stubGlobal("fetch", inviteFetch);
    readPotStateMock.mockResolvedValue({ ...POT, accumulator: BigInt(150000000) });
    readKeySlotsMock.mockResolvedValue([
      { id: 0, scheme: "Ed25519", purpose: "Ops", pubkeyHex: "bb".repeat(32), active: true, createdS: 1 },
      { id: 1, scheme: "MlDsa65", purpose: "Ops", pubkeyHex: "aa".repeat(1952), active: true, createdS: 2 },
    ]);

    render(<PotPage />);

    expect(await screen.findByRole("heading", { name: "School fees" })).toBeTruthy();
    expect(screen.getByText(/XLM pot/i)).toBeTruthy();
    expect(await screen.findByText("20 XLM")).toBeTruthy();
    expect(screen.getByText(/15 XLM of 30 XLM used in the last 24 hours/i)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: /limit used in the last 24 hours/i }).getAttribute("aria-valuenow")).toBe("50");

    // Panels start empty; Confirm stays disabled until a valid amount is typed.
    fireEvent.click(screen.getByRole("button", { name: "Add money from this browser" }));
    const amountInput = screen.getByLabelText(/Amount \(XLM\)/i) as HTMLInputElement;
    expect(amountInput.value).toBe("");
    expect((screen.getByRole("button", { name: "Confirm and send" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(amountInput, { target: { value: "abc" } });
    expect(screen.getByText(/at most 7 decimal places/i)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Confirm and send" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(amountInput, { target: { value: "0" } });
    expect((screen.getByRole("button", { name: "Confirm and send" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(amountInput, { target: { value: "20" } });
    expect((screen.getByRole("button", { name: "Confirm and send" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(/network fee/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Pay panel: purpose starts empty; over the 10 XLM cap shows the approval warning.
    fireEvent.click(screen.getByRole("button", { name: "Pay school fees" }));
    const payAmount = screen.getByLabelText(/Amount \(XLM\)/i) as HTMLInputElement;
    const purposeInput = screen.getByLabelText(/What is this payment for/i) as HTMLInputElement;
    expect(payAmount.value).toBe("");
    expect(purposeInput.value).toBe("");
    fireEvent.change(payAmount, { target: { value: "15" } });
    expect(screen.getByText(/Over 10 XLM needs your guardian's approval before it is sent\./i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send for approval" })).toBeTruthy();
    fireEvent.change(payAmount, { target: { value: "5" } });
    expect(screen.queryByText(/needs your guardian's approval/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Confirm and send" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Members come from the shared index when available.
    expect((await screen.findAllByText(/Ada/)).length).toBeGreaterThan(0);

    // Creating an invite signs with the owner key and shows the one-time link.
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    fireEvent.click(screen.getByRole("button", { name: "Invite a guardian" }));
    expect(await screen.findByText(new RegExp(`/invite/test-token-123`))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /copy invite link/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/invite/test-token-123")));

    // Technical detail stays behind the collapsed disclosure, in plain words.
    expect(screen.getByText("Technical details")).toBeTruthy();
    expect(document.body.textContent).not.toContain("ML-DSA");
    expect(document.body.textContent).not.toContain("stroops");

    expect(screen.queryByText(MISSING_KEYS)).toBeNull();
    const text = document.body.textContent || "";
    expect(text).not.toContain("SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(text).not.toContain("SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB");
    expect(text).not.toContain("SDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD");
    expect(text).not.toContain("cc".repeat(4032));
  });

  it("Remove keys from this browser removes only that pot's keys and confirms", async () => {
    savePot(makeStored(POT_ID));
    savePot(makeStored(OTHER_ID));
    readPotStateMock.mockResolvedValue(POT);

    render(<PotPage />);
    fireEvent.click(await screen.findByRole("button", { name: /add money/i }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByText("Technical details"));
    fireEvent.click(await screen.findByRole("button", { name: /remove keys from this browser/i }));

    expect(screen.getByText(/remove the keys for this pot from this browser\? this cannot be undone\./i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /yes, remove keys/i }));

    expect(loadPot(POT_ID)).toBeNull();
    expect(loadPot(OTHER_ID)).not.toBeNull();
    expect(screen.getByText(/keys for this pot were removed from this browser\./i)).toBeTruthy();
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add money" })).toBeNull();
  });

  const VIEWER_GUARDIAN = "GD2PWXR6WKZJIFQ5SWOCP4SFDHTAEAK3THC7H75IY6MDEVCNVIOBNOV7";

  function saveViewerRecord(role: "guardian" | "member") {
    saveGuardianPot({
      potId: POT_ID,
      name: "School fees",
      token: "XLM",
      tokenSacId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      ownerPublicKey: PARENT,
      publicKey: VIEWER_GUARDIAN,
      displayName: role === "guardian" ? "Grace" : "Musa",
      role,
      guardianEdSecret: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      guardianMlDsaSecretHex: "cc".repeat(4032),
      guardianMlDsaPublicKeyHex: "aa".repeat(1952),
      slotId: 2,
    });
  }

  function stubApiDetails(members: unknown[], pendingPayments: unknown[] = [], payments: unknown[] = []) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/approve")) {
          return { ok: true, status: 200, json: async () => ({ pending: { id: "pending-1", status: "approved" } }) } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ members, invites: [], payments, pendingPayments }),
        } as unknown as Response;
      }),
    );
  }

  it("owner also sees the wallet panel, and wallet-funded rows are labelled by wallet address", async () => {
    savePot(makeStored(POT_ID, { name: "School fees" }));
    readPotStateMock.mockResolvedValue(POT);
    stubApiDetails(
      [],
      [],
      [
        {
          tx_hash: "a".repeat(64),
          kind: "fund",
          amount_units: "50000000",
          token: "XLM",
          from_address: "GB76LEPO74WQPEMIIWFFB3AAEOCYZRFQ6TRQZ565RBUS2B27QSHMJXYV",
          to_address: null,
          purpose: null,
          funded_by_name: "wallet GB76LE…MJXYV",
          ledger: 6271000,
          confirmed_at: "2026-12-15T12:00:00.000Z",
        },
      ],
    );

    render(<PotPage />);

    expect(await screen.findByRole("button", { name: "Connect wallet" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Fund from wallet/i })).toBeTruthy();
    expect(await screen.findByText(/from wallet GB76LE…MJXYV/i)).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("guardian viewer sees read views and pending approvals, but no fund or pay actions", async () => {
    saveViewerRecord("guardian");
    readPotStateMock.mockResolvedValue(POT);
    stubApiDetails(
      [{ public_key: VIEWER_GUARDIAN, role: "guardian", display_name: "Grace", joined_at: "2026-12-15T12:00:00.000Z" }],
      [
        {
          id: "pending-1",
          amount_units: "150000000",
          token: "XLM",
          purpose: "Term fees",
          requested_by: PARENT,
          status: "pending",
          approved_by: null,
          tx_hash: null,
          created_at: "2026-12-15T12:00:00.000Z",
        },
      ],
    );

    render(<PotPage />);

    expect(await screen.findByText(/Payments waiting for approval/i)).toBeTruthy();
    expect(screen.getByText(/15 XLM/)).toBeTruthy();
    expect(screen.getByText(/Waiting for guardian approval/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add money" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Pay school fees" })).toBeNull();
    expect(screen.queryByText(MISSING_KEYS)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("member viewer sees the Fund button and no spend or approve actions", async () => {
    saveViewerRecord("member");
    readPotStateMock.mockResolvedValue(POT);
    stubApiDetails([
      { public_key: VIEWER_GUARDIAN, role: "member", display_name: "Musa", joined_at: "2026-12-15T12:00:00.000Z" },
    ]);

    render(<PotPage />);

    expect(await screen.findByRole("button", { name: "Add money from this browser" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pay school fees" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByText(MISSING_KEYS)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("connects a wallet through the kit into the header chip and disconnects from its popover", async () => {
    savePot(makeStored(POT_ID));
    readPotStateMock.mockResolvedValue(POT);

    render(<PotPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Connect wallet" }));
    const chip = await screen.findByRole("button", { name: /GB76LE…MJXYV/ });
    expect(chip).toBeTruthy();

    fireEvent.click(chip);
    expect(screen.getByRole("button", { name: /copy address/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Disconnect" }));
    expect(await screen.findByRole("button", { name: "Connect wallet" })).toBeTruthy();
  });

  it("does not carry the previous pot's members onto the next pot when navigating", async () => {
    savePot(makeStored(POT_ID));
    readPotStateMock.mockResolvedValue(POT);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes(POT_ID)) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              members: [
                { public_key: "GD2PWXR6WKZJIFQ5SWOCP4SFDHTAEAK3THC7H75IY6MDEVCNVIOBNOV7", role: "guardian", display_name: "Ada", joined_at: "2026-12-15T12:00:00.000Z" },
              ],
              invites: [],
              payments: [],
            }),
          } as unknown as Response;
        }
        return { ok: false, status: 404, json: async () => ({ error: "Pot not found." }) } as unknown as Response;
      }),
    );

    const { rerender } = render(<PotPage />);
    expect((await screen.findAllByText(/Ada/)).length).toBeGreaterThan(0);

    navMock.id = OTHER_ID;
    rerender(<PotPage />);

    await waitFor(() => expect(screen.queryByText(/Ada/)).toBeNull());
    vi.unstubAllGlobals();
  });
});
