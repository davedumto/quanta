import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createPotMock, readCapsMock } = vi.hoisted(() => ({
  createPotMock: vi.fn(),
  readCapsMock: vi.fn(),
}));

vi.mock("../lib/createPot", () => ({
  createPot: createPotMock,
}));

vi.mock("../lib/readPot", () => ({
  readCaps: readCapsMock,
}));

import NewPotPage from "../app/app/new/page";
import { loadPot, POT_KEYS_WARNING } from "@/lib/potStore";
import { explorerTx } from "@/lib/stellar";

const CONTRACT_ID = "CNEWPOTNEWPOTNEWPOTNEWPOTNEWPOTNEWPOTNEWPOTNEWPOTNEWPOTNEWP";
const DEPLOY_HASH = "a".repeat(64);
const INIT_HASH = "b".repeat(64);
const ADD_SLOT_HASH = "c".repeat(64);

const CREATED = {
  contractId: CONTRACT_ID,
  createdAt: "2026-12-15T10:00:00.000Z",
  parentPublicKey: "GDDPF6BJRO66VYEIOS4ODEN4RIUWJZTK4DXGBX2VOTLZHZW5TZ22WC5F",
  guardianPublicKey: "GCFQMNQMCLGYM3PBLTDXCM76KXMCUKOGJF2IKPCYOCQIYLFJZDSRASVB",
  guardianMlDsaPublicKeyHex: "aa".repeat(1952),
  opsEdPublicKey: "GARK2CR6AXDS7KGR7VDBK3UAHWO2SB5GOUGJLCOSOSODJZRQLPLJDRQR",
  mlSlotId: 1,
  parentSecret: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  guardianEdSecret: "SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  guardianMlDsaSecretHex: "cc".repeat(4032),
  opsEdSecret: "SDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  deployHash: DEPLOY_HASH,
  initializeHash: INIT_HASH,
  addSlotHash: ADD_SLOT_HASH,
  token: "XLM" as const,
  caps: { perTx: BigInt(100000000), perPeriod: BigInt(300000000), periodS: BigInt(86400) },
};

describe("/app/new", () => {
  beforeEach(() => {
    createPotMock.mockReset();
    readCapsMock.mockReset();
    readCapsMock.mockResolvedValue({
      perTx: BigInt(100000000),
      perPeriod: BigInt(300000000),
      periodS: BigInt(86400),
      ledger: 6266000,
    });
    window.localStorage.clear();
  });

  it("shows the browser-only keys warning before any key is made", async () => {
    render(<NewPotPage />);
    expect(screen.getAllByText(POT_KEYS_WARNING).length).toBeGreaterThan(0);
    expect(window.localStorage.length).toBe(0);
    await screen.findByText(/read from testnet reference contract/i);
    expect(screen.getByRole("button", { name: /create pot/i })).toBeTruthy();
    expect(screen.getByText("Testnet only. Not audited. No real funds held.")).toBeTruthy();
  });

  it("reads caps from the reference contract and shows them", async () => {
    render(<NewPotPage />);
    expect(await screen.findByText(/10 XLM \(100000000 stroops\)/i)).toBeTruthy();
    expect(screen.getByText(/30 XLM \(300000000 stroops\)/i)).toBeTruthy();
    expect(screen.getByText(/86400 seconds/i)).toBeTruthy();
    expect(screen.getByText(/read from testnet reference contract CAJBD4JE/i)).toBeTruthy();
  });

  it("creates a pot, shows each transaction hash with an explorer link and stores keys locally", async () => {
    createPotMock.mockImplementation(async ({ onProgress }: { onProgress?: (p: unknown) => void }) => {
      onProgress?.({
        step: "deploy",
        label: "Deploy vault from WASM hash",
        status: "done",
        hash: DEPLOY_HASH,
        explorer: explorerTx(DEPLOY_HASH),
        detail: CONTRACT_ID,
      });
      onProgress?.({
        step: "initialize",
        label: "Initialize caps, owner and guardian",
        status: "done",
        hash: INIT_HASH,
        explorer: explorerTx(INIT_HASH),
      });
      onProgress?.({
        step: "addKeySlot",
        label: "Register guardian ML-DSA-65 slot",
        status: "done",
        hash: ADD_SLOT_HASH,
        explorer: explorerTx(ADD_SLOT_HASH),
      });
      onProgress?.({ step: "verify", label: "Verify key slots on testnet", status: "done", detail: "slot 1" });
      return CREATED;
    });

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    render(<NewPotPage />);
    await screen.findByText(/read from testnet reference contract/i);
    fireEvent.click(screen.getByRole("button", { name: /create pot/i }));

    await screen.findByText(CONTRACT_ID);
    expect(screen.getAllByText(DEPLOY_HASH).length).toBeGreaterThan(0);
    expect(screen.getAllByText(INIT_HASH).length).toBeGreaterThan(0);
    expect(screen.getAllByText(ADD_SLOT_HASH).length).toBeGreaterThan(0);
    expect(screen.getByText(/slot 1, active, verified by read-back/i)).toBeTruthy();
    expect(screen.getByText(/keys for this pot are saved in this browser/i)).toBeTruthy();

    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toContain(explorerTx(DEPLOY_HASH));
    expect(hrefs).toContain(explorerTx(INIT_HASH));
    expect(hrefs).toContain(explorerTx(ADD_SLOT_HASH));

    const stored = loadPot(CONTRACT_ID);
    expect(stored).not.toBeNull();
    expect(stored?.token).toBe("XLM");
    expect(stored?.tokenSacId).toBe("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
    expect(stored?.parentSecret).toBe(CREATED.parentSecret);
    expect(stored?.opsEdSecret).toBe(CREATED.opsEdSecret);

    const text = document.body.textContent || "";
    expect(text).not.toContain(CREATED.parentSecret);
    expect(text).not.toContain(CREATED.guardianEdSecret);
    expect(text).not.toContain(CREATED.guardianMlDsaSecretHex);
    expect(text).not.toContain(CREATED.opsEdSecret);
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it("creates a USDC pot with the token selector and stores the USDC SAC", async () => {
    createPotMock.mockResolvedValue({
      ...CREATED,
      token: "USDC",
      contractId: "CUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDC",
    });

    render(<NewPotPage />);
    await screen.findByText(/read from testnet reference contract/i);

    // XLM is preselected.
    expect((screen.getByRole("radio", { name: /XLM \(default\)/i }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: /^USDC$/i }));
    expect(await screen.findByText(/30 USDC \(300000000 base units\)/i)).toBeTruthy();
    expect(screen.getByText(/a USDC trustline lets the parent account hold it/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /create pot/i }));

    await screen.findByText("CUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDC");
    expect(createPotMock).toHaveBeenCalledWith(expect.objectContaining({ token: "USDC" }));
    expect(screen.getByText(/patched contract checks that the token_id matches the signed payload/i)).toBeTruthy();
    expect(screen.getByText(/pot record is local to one browser/i)).toBeTruthy();

    const stored = loadPot("CUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDC");
    expect(stored?.token).toBe("USDC");
    expect(stored?.tokenSacId).toBe("CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA");
  });

  it("shows the real error and stores nothing when creation fails", async () => {
    createPotMock.mockRejectedValue(new Error("Deploy simulation error: HostError: Error(WasmVm, InvalidAction)"));

    render(<NewPotPage />);
    await screen.findByText(/read from testnet reference contract/i);
    fireEvent.click(screen.getByRole("button", { name: /create pot/i }));

    await waitFor(() => {
      expect(screen.getByText(/Deploy simulation error: HostError: Error\(WasmVm, InvalidAction\)/i)).toBeTruthy();
    });
    expect(screen.queryByText(/slot 1, active, verified by read-back/i)).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });
});
