import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { readTokenBalanceMock } = vi.hoisted(() => ({ readTokenBalanceMock: vi.fn() }));
vi.mock("../lib/readPot", () => ({
  readTokenBalance: (...args: unknown[]) => readTokenBalanceMock(...args),
}));

import MyPotsPage from "../app/app/page";
import { savePot, type StoredPot } from "@/lib/potStore";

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
});
