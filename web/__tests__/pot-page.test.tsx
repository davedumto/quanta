import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { savePot, loadPot, type StoredPot } from "@/lib/potStore";

const { readPotStateMock, readKeySlotsMock } = vi.hoisted(() => ({
  readPotStateMock: vi.fn(),
  readKeySlotsMock: vi.fn(),
}));

vi.mock("../lib/readPot", () => ({
  readPotState: (...args: unknown[]) => readPotStateMock(...args),
  readKeySlots: (...args: unknown[]) => readKeySlotsMock(...args),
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
    readKeySlotsMock.mockResolvedValue([]);
    window.localStorage.clear();
  });

  it("shows live pot values and the missing-keys message when this browser has no keys", async () => {
    readPotStateMock.mockResolvedValue(POT);
    render(<PotPage />);

    await waitFor(() => expect(screen.getByText(/read from testnet, ledger 6267000/i)).toBeTruthy());
    // No pot record in this browser, so the app cannot know which token the
    // pot was funded with; it shows the raw units instead of guessing XLM.
    expect(screen.getByText(/10 token units \(100000000 base units\)/i)).toBeTruthy();
    expect(screen.getByText(/30 token units \(300000000 base units\)/i)).toBeTruthy();
    expect(screen.getByText(PARENT)).toBeTruthy();
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /fund pot/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /pay school fees/i })).toBeNull();
    expect(screen.getByText("Testnet only. Not audited. No real funds held.")).toBeTruthy();
  });

  it("shows the real error when the testnet read fails", async () => {
    readPotStateMock.mockRejectedValue(new Error("RPC timeout: getLedgerEntries failed"));
    render(<PotPage />);
    await waitFor(() => {
      expect(screen.getByText(/Error: RPC timeout: getLedgerEntries failed/i)).toBeTruthy();
    });
    expect(screen.queryByText(/read from testnet, ledger/i)).toBeNull();
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
  });

  it("shows Fund pot and Pay school fees when the keys are in this browser", async () => {
    savePot(makeStored(POT_ID));
    readPotStateMock.mockResolvedValue(POT);
    readKeySlotsMock.mockResolvedValue([
      { id: 0, scheme: "Ed25519", purpose: "Ops", pubkeyHex: "bb".repeat(32), active: true, createdS: 1 },
      { id: 1, scheme: "MlDsa65", purpose: "Ops", pubkeyHex: "aa".repeat(1952), active: true, createdS: 2 },
    ]);

    render(<PotPage />);

    expect(await screen.findByRole("button", { name: /fund pot \(20 XLM\)/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /pay school fees \(15 XLM\)/i })).toBeTruthy();
    expect(screen.getByText(/keys for this pot are in this browser/i)).toBeTruthy();
    expect(screen.getByText(OPS)).toBeTruthy();
    expect(screen.queryByText(MISSING_KEYS)).toBeNull();

    const text = document.body.textContent || "";
    expect(text).not.toContain("SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(text).not.toContain("SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB");
    expect(text).not.toContain("SDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD");
    expect(text).not.toContain("cc".repeat(4032));
  });

  it("Clear keys for this pot removes only that pot's keys and confirms", async () => {
    savePot(makeStored(POT_ID));
    savePot(makeStored(OTHER_ID));
    readPotStateMock.mockResolvedValue(POT);

    render(<PotPage />);
    fireEvent.click(await screen.findByRole("button", { name: /clear keys for this pot/i }));

    expect(screen.getByText(/remove the keys for this pot from this browser\? this cannot be undone\./i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /yes, clear keys/i }));

    expect(loadPot(POT_ID)).toBeNull();
    expect(loadPot(OTHER_ID)).not.toBeNull();
    expect(screen.getByText(/keys for this pot were removed from this browser\./i)).toBeTruthy();
    expect(screen.getByText(MISSING_KEYS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /fund pot \(20 XLM\)/i })).toBeNull();
  });
});
