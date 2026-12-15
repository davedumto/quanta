import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import MyPotsPage from "../app/app/page";
import { savePot, type StoredPot } from "@/lib/potStore";

const POT_A = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
const POT_B = "CDOVPCZB2SH6XPKVHCPSMJY5EYG4DFQBSQIIJODLRVO2765NGEVQ4V2Q";
const PARENT_A = "GDDPF6BJRO66VYEIOS4ODEN4RIUWJZTK4DXGBX2VOTLZHZW5TZ22WC5F";
const PARENT_B = "GDVT7MCVHAHR647UAASZCDQ26JGY4MFDS2RZMXLXGG2JWPN55XKWB4KE";

function makePot(contractId: string, parentPublicKey: string, createdAt: string): StoredPot {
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
  };
}

describe("/app My pots", () => {
  beforeEach(() => window.localStorage.clear());

  it("shows a single Create a pot button when the list is empty", async () => {
    render(<MyPotsPage />);
    expect(await screen.findByText(/no pots are stored in this browser yet/i)).toBeTruthy();
    const create = screen.getByRole("link", { name: "Create a pot." });
    expect(create.getAttribute("href")).toBe("/app/new");
    expect(screen.queryByTestId(`pot-${POT_A}`)).toBeNull();
    expect(screen.getByText("Testnet only. Not audited. No real funds held.")).toBeTruthy();
  });

  it("lists only pots stored in this browser with contract ID, parent address and created date", async () => {
    savePot(makePot(POT_A, PARENT_A, "2026-12-15T10:00:00.000Z"));
    savePot(makePot(POT_B, PARENT_B, "2026-12-16T11:30:00.000Z"));
    window.localStorage.setItem("quanta-vault:pot:v1:BROKEN", "{not-json");

    render(<MyPotsPage />);

    const potA = await screen.findByTestId(`pot-${POT_A}`);
    const potB = screen.getByTestId(`pot-${POT_B}`);
    expect(within(potA).getByRole("link", { name: POT_A }).getAttribute("href")).toBe(`/app/pot/${POT_A}`);
    expect(within(potB).getByRole("link", { name: POT_B }).getAttribute("href")).toBe(`/app/pot/${POT_B}`);
    expect(within(potA).getByText(new RegExp(`parent ${PARENT_A}`))).toBeTruthy();
    expect(within(potB).getByText(new RegExp(`parent ${PARENT_B}`))).toBeTruthy();
    expect(within(potA).getByText(/created/i)).toBeTruthy();

    expect(screen.queryByText("BROKEN")).toBeNull();
    expect(screen.queryByRole("link", { name: "Create a pot." })).toBeNull();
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
