import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { readTokenBalanceMock } = vi.hoisted(() => ({ readTokenBalanceMock: vi.fn() }));
vi.mock("../lib/readPot", () => ({
  readTokenBalance: (...args: unknown[]) => readTokenBalanceMock(...args),
}));

import MyPotsPage from "../app/app/page";
import { savePot, type StoredPot } from "@/lib/potStore";
import { balanceLoader } from "@/lib/useBalances";

const POT_A = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
const POT_B = "CDOVPCZB2SH6XPKVHCPSMJY5EYG4DFQBSQIIJODLRVO2765NGEVQ4V2Q";
const PARENT_A = "GDDPF6BJRO66VYEIOS4ODEN4RIUWJZTK4DXGBX2VOTLZHZW5TZ22WC5F";
const PARENT_B = "GDVT7MCVHAHR647UAASZCDQ26JGY4MFDS2RZMXLXGG2JWPN55XKWB4KE";

function makePot(
  contractId: string,
  parentPublicKey: string,
  createdAt: string,
  overrides: Partial<StoredPot> = {},
): StoredPot {
  return {
    version: 1,
    contractId,
    createdAt,
    token: "XLM",
    tokenSacId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    parentPublicKey,
    guardianPublicKey: "GACA7UVD5GXA6N45KEWIZXDZEUX44DSY3POTWLP2HDSYYC7O73CHX4T4",
    guardianMlDsaPublicKeyHex: "aa".repeat(1952),
    opsEdPublicKey: parentPublicKey,
    mlSlotId: 1,
    parentSecret: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    guardianEdSecret: "SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    guardianMlDsaSecretHex: "cc".repeat(4032),
    opsEdSecret: "SDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
    ...overrides,
  };
}

describe("/app My pots", () => {
  beforeEach(() => {
    window.localStorage.clear();
    balanceLoader.invalidateAll(); // the loader's cache is shared across renders on purpose
    readTokenBalanceMock.mockReset();
    readTokenBalanceMock.mockResolvedValue(BigInt(0));
  });

  it("shows one sentence and one Create a pot button when the list is empty", async () => {
    render(<MyPotsPage />);
    expect(await screen.findByText(/no pots are stored in this browser yet/i)).toBeTruthy();
    const create = screen.getByRole("link", { name: "Create a pot" });
    expect(create.getAttribute("href")).toBe("/app/new");
    expect(screen.queryByTestId(`pot-${POT_A}`)).toBeNull();
    expect(screen.getAllByText("Testnet only. Not audited. No real funds held.").length).toBeGreaterThan(0);
  });

  it("shows each pot as a card with name, token, readable balance, next step, short ID and link", async () => {
    readTokenBalanceMock.mockImplementation(async (contractId: string) =>
      contractId === POT_A ? BigInt(200000000) : BigInt(0),
    );
    savePot(makePot(POT_A, PARENT_A, "2026-12-15T10:00:00.000Z", { name: "School fees" }));
    savePot(makePot(POT_B, PARENT_B, "2026-12-16T11:30:00.000Z"));
    window.localStorage.setItem("quanta-vault:pot:v1:BROKEN", "{not-json");

    render(<MyPotsPage />);

    const potA = await screen.findByTestId(`pot-${POT_A}`);
    const potB = screen.getByTestId(`pot-${POT_B}`);

    // Name (or a plain fallback), token, readable balance and next step.
    expect(within(potA).getByRole("heading", { name: "School fees" })).toBeTruthy();
    expect(within(potB).getByRole("heading", { name: "Family pot" })).toBeTruthy();
    expect(await within(potA).findByText("20 XLM")).toBeTruthy();
    expect(within(potA).getByText(/ready to pay school fees/i)).toBeTruthy();
    expect(await within(potB).findByText("0 XLM")).toBeTruthy();
    expect(within(potB).getByText(/add money to get started/i)).toBeTruthy();
    expect(within(potA).getByText(/XLM pot/i)).toBeTruthy();

    // Short ID with a copy button; the full ID is not shown as link text.
    expect(within(potA).getByText("CDLRDI…LF4MT")).toBeTruthy();
    expect(within(potA).queryByRole("link", { name: POT_A })).toBeNull();
    expect(within(potA).getByRole("button", { name: new RegExp(`Copy pot ID ${POT_A}`) })).toBeTruthy();
    expect(within(potA).getByRole("link", { name: "Open pot" }).getAttribute("href")).toBe(`/app/pot/${POT_A}`);
    expect(within(potB).getByRole("link", { name: "Open pot" }).getAttribute("href")).toBe(`/app/pot/${POT_B}`);

    // No raw parent address or jargon on the card.
    expect(within(potA).queryByText(new RegExp(PARENT_A))).toBeNull();
    expect(document.body.textContent).not.toContain("stroops");

    expect(screen.queryByText("BROKEN")).toBeNull();
    expect(screen.queryByRole("link", { name: "Create a pot" })).toBeNull();
    expect(screen.getByRole("link", { name: "Create another pot" })).toBeTruthy();
  });

  it("still lists the pot after a reload (fresh render from localStorage)", async () => {
    savePot(makePot(POT_A, PARENT_A, "2026-12-15T10:00:00.000Z"));

    const first = render(<MyPotsPage />);
    expect(await screen.findByTestId(`pot-${POT_A}`)).toBeTruthy();
    first.unmount();

    render(<MyPotsPage />);
    expect(await screen.findByTestId(`pot-${POT_A}`)).toBeTruthy();
    expect(window.localStorage.getItem("quanta-vault:pot:v1:" + POT_A)).not.toBeNull();
  });
  it("shows 'Balance not available' with a working Retry when the balance cannot be read, instead of 'Checking' forever", async () => {
    savePot(makePot(POT_A, PARENT_A, "2026-12-15T10:00:00.000Z", { name: "School fees" }));
    readTokenBalanceMock.mockRejectedValueOnce(new Error("balance simulation error: rpc down"));

    render(<MyPotsPage />);
    const card = await screen.findByTestId(`pot-${POT_A}`);

    expect(await within(card).findByText("Balance not available")).toBeTruthy();
    expect(within(card).getByText("Could not check the balance.")).toBeTruthy();
    expect(within(card).queryByText(/checking the balance/i)).toBeNull();
    expect(card.textContent).not.toContain("rpc down");

    readTokenBalanceMock.mockResolvedValueOnce(BigInt(200000000));
    fireEvent.click(within(card).getByRole("button", { name: /retry checking the balance of school fees/i }));

    expect(await within(card).findByText("20 XLM")).toBeTruthy();
    expect(within(card).getByText(/ready to pay school fees/i)).toBeTruthy();
    expect(within(card).queryByRole("button", { name: /retry/i })).toBeNull();
  });

  it("reads each pot's balance once, and not again when the list is opened a second time", async () => {
    savePot(makePot(POT_A, PARENT_A, "2026-12-15T10:00:00.000Z"));
    savePot(makePot(POT_B, PARENT_B, "2026-12-16T11:30:00.000Z"));
    readTokenBalanceMock.mockResolvedValue(BigInt(200000000));

    const first = render(<MyPotsPage />);
    await waitFor(() => expect(screen.getAllByText("20 XLM")).toHaveLength(2));
    first.unmount();
    expect(readTokenBalanceMock).toHaveBeenCalledTimes(2);

    render(<MyPotsPage />);
    // Cached: the balance is on screen immediately, with no "…" placeholder.
    expect(screen.getAllByText("20 XLM")).toHaveLength(2);
    expect(readTokenBalanceMock).toHaveBeenCalledTimes(2);
  });

  it("never asks the network for more than 4 balances at a time, however many pots there are", async () => {
    const ids = Array.from({ length: 7 }, (_, i) => `C${String(i).padStart(55, "A")}`);
    ids.forEach((id, i) => savePot(makePot(id, PARENT_A, `2026-12-15T10:0${i}:00.000Z`)));
    let active = 0;
    let peak = 0;
    readTokenBalanceMock.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return BigInt(0);
    });

    render(<MyPotsPage />);

    await waitFor(() => expect(screen.getAllByText("0 XLM")).toHaveLength(7));
    expect(readTokenBalanceMock).toHaveBeenCalledTimes(7);
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
  });
});
