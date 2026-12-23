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

vi.mock("lottie-react", () => ({
  Lottie: () => <span data-testid="tick-animation" />,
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

  async function goToStep3() {
    const nameInput = screen.getByLabelText("Pot name") as HTMLInputElement;
    if (!nameInput.value) fireEvent.change(nameInput, { target: { value: "School fees" } });
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await screen.findByText(/contract allows up to 10/i);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  }

  it("shows the browser-only keys warning before any key is made", async () => {
    render(<NewPotPage />);
    expect(screen.getAllByText(POT_KEYS_WARNING).length).toBeGreaterThan(0);
    expect(window.localStorage.length).toBe(0);
    expect(screen.getByText(/Step 1: Name and token/i)).toBeTruthy();
    expect(screen.getByText(/Step 2: Limits/i)).toBeTruthy();
    expect(screen.getAllByText("Testnet only. Not audited. No real funds held.").length).toBeGreaterThan(0);
    // Nothing has been stored yet.
    expect(window.localStorage.length).toBe(0);
  });

  it("shows the limits in plain words on the Limits step, bounded by the contract limits", async () => {
    render(<NewPotPage />);
    fireEvent.change(await screen.findByLabelText("Pot name"), { target: { value: "School fees" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/Up to 10 XLM per payment/i)).toBeTruthy();
    expect(screen.getByText(/contract allows up to 10 XLM/i)).toBeTruthy();
    expect(screen.getByText(/Up to 30 XLM per 24 hours/i)).toBeTruthy();
    expect(screen.getByLabelText(/Most for one payment/i)).toBeTruthy();
    expect(screen.getByLabelText(/Most in 24 hours/i)).toBeTruthy();
    expect(document.body.textContent).not.toContain("stroops");
  });

  it("requires a pot name of 2 to 40 characters before continuing", async () => {
    render(<NewPotPage />);
    const nameInput = await screen.findByLabelText("Pot name");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/between 2 and 40 characters/i)).toBeTruthy();
    expect(screen.getByText(/Step 1: Name and token/i)).toBeTruthy();
    fireEvent.change(nameInput, { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/between 2 and 40 characters/i)).toBeTruthy();
    fireEvent.change(nameInput, { target: { value: "School fees" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/contract allows up to 10/i)).toBeTruthy();
  });

  it("refuses a limit above the contract maximum before creating anything", async () => {
    render(<NewPotPage />);
    fireEvent.change(await screen.findByLabelText("Pot name"), { target: { value: "School fees" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText(/contract allows up to 10 XLM/i);
    fireEvent.change(screen.getByLabelText(/Most for one payment/i), { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/one payment can be at most 10 XLM/i)).toBeTruthy();
    expect(createPotMock).not.toHaveBeenCalled();
  });

  it("creates a pot through the three steps, shows Done lines with explorer links and stores keys locally", async () => {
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

    const fetchSpy = vi.fn(async (...args: unknown[]) => { void args; return { ok: true, json: async () => ({}) } as unknown as Response; });
    vi.stubGlobal("fetch", fetchSpy);

    render(<NewPotPage />);
    fireEvent.change(await screen.findByLabelText("Pot name"), { target: { value: "School fees" } });
    await goToStep3();
    fireEvent.click(screen.getByRole("button", { name: "Create pot" }));

    expect(await screen.findByText(/School fees is ready/i)).toBeTruthy();
    expect(screen.getByText(/keys for this pot are saved in this browser/i)).toBeTruthy();

    // One progress line per stage; each Done line links to its transaction.
    expect(screen.getByTestId("progress-creating")).toBeTruthy();
    expect(screen.getByText(/Creating the pot/i)).toBeTruthy();
    expect(screen.getByText(/Setting up the vault/i)).toBeTruthy();
    expect(screen.getByText(/Adding the second key/i)).toBeTruthy();
    expect(screen.getAllByText(/Done/i).length).toBeGreaterThanOrEqual(3);

    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toContain(explorerTx(DEPLOY_HASH));
    expect(hrefs).toContain(explorerTx(INIT_HASH));
    expect(hrefs).toContain(explorerTx(ADD_SLOT_HASH));
    expect(hrefs).toContain(`/app/pot/${CONTRACT_ID}`);

    // The chosen limits are passed to creation.
    expect(createPotMock).toHaveBeenCalledWith(
      expect.objectContaining({
        token: "XLM",
        limits: { perTx: BigInt(100000000), perPeriod: BigInt(300000000) },
      }),
    );

    const stored = loadPot(CONTRACT_ID);
    expect(stored).not.toBeNull();
    expect(stored?.name).toBe("School fees");
    expect(stored?.token).toBe("XLM");
    expect(stored?.tokenSacId).toBe("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
    expect(stored?.parentSecret).toBe(CREATED.parentSecret);
    expect(stored?.opsEdSecret).toBe(CREATED.opsEdSecret);

    const text = document.body.textContent || "";
    expect(text).not.toContain(CREATED.parentSecret);
    expect(text).not.toContain(CREATED.guardianEdSecret);
    expect(text).not.toContain(CREATED.guardianMlDsaSecretHex);
    expect(text).not.toContain(CREATED.opsEdSecret);
    expect(text).not.toContain("ML-DSA");
    expect(text).not.toContain("stroops");
    // The only request is pot registration, and it carries no secrets.
    expect(fetchSpy).toHaveBeenCalled();
    for (const [url] of fetchSpy.mock.calls) {
      expect(String(url)).toBe("/api/pots");
    }
    const registrationBody = JSON.stringify(fetchSpy.mock.calls);
    for (const secret of [CREATED.parentSecret, CREATED.guardianEdSecret, CREATED.guardianMlDsaSecretHex, CREATED.opsEdSecret]) {
      expect(registrationBody).not.toContain(secret);
    }

    vi.unstubAllGlobals();
  });

  it("creates a USDC pot with the token selector and stores the USDC SAC", async () => {
    createPotMock.mockResolvedValue({
      ...CREATED,
      token: "USDC",
      contractId: "CUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDCPOTUSDC",
    });

    render(<NewPotPage />);

    // XLM is preselected.
    expect((screen.getByRole("radio", { name: /XLM \(default\)/i }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: /^USDC/i }));
    expect(screen.getByText(/dollar-backed coin/i)).toBeTruthy();

    await goToStep3();
    expect(screen.getByText(/30 USDC/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create pot" }));

    await screen.findByText(/is ready/i);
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
    await goToStep3();
    fireEvent.click(screen.getByRole("button", { name: "Create pot" }));

    await waitFor(() => {
      expect(screen.getByText(/Deploy simulation error: HostError: Error\(WasmVm, InvalidAction\)/i)).toBeTruthy();
    });
    expect(screen.queryByText(/is ready/i)).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it("says the pot is saved on-chain but not synced when registration fails, and retries", async () => {
    createPotMock.mockResolvedValue(CREATED);
    let registrations = 0;
    const fetchSpy = vi.fn(async (...args: unknown[]) => {
      void args;
      registrations += 1;
      return registrations === 1
        ? ({ ok: false, status: 503, json: async () => ({ error: "Index is down" }) } as unknown as Response)
        : ({ ok: true, status: 200, json: async () => ({ pot: {} }) } as unknown as Response);
    });
    vi.stubGlobal("fetch", fetchSpy);

    render(<NewPotPage />);
    await goToStep3();
    fireEvent.click(screen.getByRole("button", { name: "Create pot" }));

    expect(await screen.findByText("Saved on-chain, not synced")).toBeTruthy();
    expect(screen.getByText(/Index is down/)).toBeTruthy();
    // The pot itself is still usable and its keys are stored.
    expect(screen.getByRole("link", { name: "Open pot" }).getAttribute("href")).toBe(`/app/pot/${CONTRACT_ID}`);
    expect(loadPot(CONTRACT_ID)).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Retry sync" }));
    await waitFor(() => expect(screen.queryByText("Saved on-chain, not synced")).toBeNull());
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
