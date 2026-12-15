import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { savePot, loadPot, type StoredPot } from "@/lib/potStore";

const { readPotStateMock, readKeySlotsMock, readTokenBalanceMock } = vi.hoisted(() => ({
  readPotStateMock: vi.fn(),
  readKeySlotsMock: vi.fn(),
  readTokenBalanceMock: vi.fn(),
}));

vi.mock("../components/PotScene", () => ({
  default: ({ name, fillFraction: f }: { name: string; fillFraction: number | null }) => (
    <div data-testid="pot-scene" data-fill={f === null ? "unknown" : String(f)}>{name}</div>
  ),
  usePrefersReducedMotion: () => false,
  clampFillFraction: (v: number | null) => v,
  fillFraction: () => null,
}));

vi.mock("lottie-react", () => ({
  Lottie: () => <span data-testid="tick-animation" />,
}));

vi.mock("../lib/readPot", () => ({
  readPotState: (...args: unknown[]) => readPotStateMock(...args),
  readKeySlots: (...args: unknown[]) => readKeySlotsMock(...args),
  readTokenBalance: (...args: unknown[]) => readTokenBalanceMock(...args),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT" }),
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

    await waitFor(() => expect(screen.getByText(/monthly limit:/i)).toBeTruthy());
    // No pot record in this browser, so the app cannot know the token; it
    // shows plain token units instead of guessing, and never raw stroops.
    expect(screen.getByText(/15 token units of 30 token units used this month/i)).toBeTruthy();
    const meter = screen.getByRole("progressbar", { name: /monthly limit used/i });
    expect(meter.getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /add money/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /pay school fees/i })).toBeNull();
    expect(document.body.textContent).not.toContain("stroops");
    expect(screen.getByText("Testnet only. Not audited. No real funds held.")).toBeTruthy();
  });

  it("shows the real error when the testnet read fails", async () => {
    readPotStateMock.mockRejectedValue(new Error("RPC timeout: getLedgerEntries failed"));
    render(<PotPage />);
    await waitFor(() => {
      expect(screen.getByText(/RPC timeout: getLedgerEntries failed/i)).toBeTruthy();
    });
    expect(screen.queryByText(/monthly limit:/i)).toBeNull();
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
  });

  it("shows the pot name, token, readable balance, actions, members and invite link when keys are in this browser", async () => {
    savePot(makeStored(POT_ID, { name: "School fees" }));
    readPotStateMock.mockResolvedValue({ ...POT, accumulator: BigInt(150000000) });
    readKeySlotsMock.mockResolvedValue([
      { id: 0, scheme: "Ed25519", purpose: "Ops", pubkeyHex: "bb".repeat(32), active: true, createdS: 1 },
      { id: 1, scheme: "MlDsa65", purpose: "Ops", pubkeyHex: "aa".repeat(1952), active: true, createdS: 2 },
    ]);

    render(<PotPage />);

    expect(await screen.findByRole("heading", { name: "School fees" })).toBeTruthy();
    expect(screen.getByText(/XLM pot/i)).toBeTruthy();
    expect(await screen.findByText("20 XLM")).toBeTruthy();
    expect(screen.getByTestId("pot-scene").getAttribute("data-fill")).toBe("0.6666");
    expect(screen.getByText(/15 XLM of 30 XLM used this month/i)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: /monthly limit used/i }).getAttribute("aria-valuenow")).toBe("50");

    // Actions open confirming panels with an amount and a fee note.
    fireEvent.click(screen.getByRole("button", { name: "Add money" }));
    expect(screen.getByLabelText(/Amount \(XLM\)/i)).toBeTruthy();
    expect((screen.getByLabelText(/Amount \(XLM\)/i) as HTMLInputElement).value).toBe("20");
    expect(screen.getByText(/network fee/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirm and send" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Pay school fees" }));
    expect((screen.getByLabelText(/Amount \(XLM\)/i) as HTMLInputElement).value).toBe("15");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Members and the invite link (copies a link carrying the pot ID).
    expect(screen.getByText(/Second trusted adult/i)).toBeTruthy();
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    fireEvent.click(screen.getByRole("button", { name: "Invite someone" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`/app/pot/${POT_ID}`)));
    expect(await screen.findByText(/invite link copied/i)).toBeTruthy();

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
});
