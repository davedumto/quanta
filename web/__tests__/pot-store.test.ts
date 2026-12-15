import { beforeEach, describe, expect, it } from "vitest";
import {
  POT_KEYS_WARNING,
  POT_STORAGE_PREFIX,
  clearPot,
  hasPot,
  listPots,
  loadPot,
  potStorageKey,
  savePot,
  type StoredPot,
} from "@/lib/potStore";
import { USDC_SAC, XLM_SAC } from "@/lib/stellar";

function makePot(contractId: string, createdAt: string, overrides: Partial<StoredPot> = {}): StoredPot {
  return {
    version: 1,
    contractId,
    createdAt,
    token: "XLM",
    tokenSacId: XLM_SAC,
    parentPublicKey: "GDVT7MCVHAHR647UAASZCDQ26JGY4MFDS2RZMXLXGG2JWPN55XKWB4KE",
    guardianPublicKey: "GACA7UVD5GXA6N45KEWIZXDZEUX44DSY3POTWLP2HDSYYC7O73CHX4T4",
    guardianMlDsaPublicKeyHex: "aa".repeat(1952),
    opsEdPublicKey: "GDDPF6BJRO66VYEIOS4ODEN4RIUWJZTK4DXGBX2VOTLZHZW5TZ22WC5F",
    mlSlotId: 1,
    parentSecret: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    guardianEdSecret: "SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    guardianMlDsaSecretHex: "cc".repeat(4032),
    opsEdSecret: "SDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
    ...overrides,
  };
}

const POT_A = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
const POT_B = "CDOVPCZB2SH6XPKVHCPSMJY5EYG4DFQBSQIIJODLRVO2765NGEVQ4V2Q";

describe("pot storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("stores each pot under its contract ID and loads it back", () => {
    const pot = makePot(POT_A, "2026-12-15T10:00:00.000Z");
    savePot(pot);

    expect(window.localStorage.getItem(potStorageKey(POT_A))).not.toBeNull();
    expect(window.localStorage.getItem(potStorageKey(POT_A))).toContain(`"${POT_A}"`);
    expect(loadPot(POT_A)).toEqual(pot);
    expect(loadPot(POT_B)).toBeNull();
    expect(hasPot(POT_A)).toBe(true);
  });

  it("lists only pots stored in this browser, newest first", () => {
    savePot(makePot(POT_A, "2026-12-15T10:00:00.000Z"));
    savePot(makePot(POT_B, "2026-12-16T10:00:00.000Z"));
    window.localStorage.setItem("unrelated-key", "not a pot");
    window.localStorage.setItem(`${POT_STORAGE_PREFIX}BROKEN`, "{not-json");

    const pots = listPots();
    expect(pots).toEqual([
      {
        contractId: POT_B,
        parentPublicKey: "GDVT7MCVHAHR647UAASZCDQ26JGY4MFDS2RZMXLXGG2JWPN55XKWB4KE",
        createdAt: "2026-12-16T10:00:00.000Z",
        token: "XLM",
        role: "owner",
      },
      {
        contractId: POT_A,
        parentPublicKey: "GDVT7MCVHAHR647UAASZCDQ26JGY4MFDS2RZMXLXGG2JWPN55XKWB4KE",
        createdAt: "2026-12-15T10:00:00.000Z",
        token: "XLM",
        role: "owner",
      },
    ]);
  });

  it("ignores a record whose key does not match its contract ID", () => {
    window.localStorage.setItem(potStorageKey(POT_A), JSON.stringify(makePot(POT_B, "2026-12-15T10:00:00.000Z")));
    expect(loadPot(POT_A)).toBeNull();
    expect(listPots()).toEqual([]);
  });

  it("clearPot removes only that pot's keys", () => {
    savePot(makePot(POT_A, "2026-12-15T10:00:00.000Z"));
    savePot(makePot(POT_B, "2026-12-15T11:00:00.000Z"));

    expect(clearPot(POT_A)).toBe(true);
    expect(loadPot(POT_A)).toBeNull();
    expect(window.localStorage.getItem(potStorageKey(POT_A))).toBeNull();
    expect(loadPot(POT_B)).not.toBeNull();
    expect(listPots().map((pot) => pot.contractId)).toEqual([POT_B]);
    expect(clearPot(POT_A)).toBe(false);
  });

  it("round-trips a USDC pot with its stored SAC", () => {
    const pot = makePot(POT_A, "2026-12-15T10:00:00.000Z", { token: "USDC", tokenSacId: USDC_SAC });
    savePot(pot);

    const loaded = loadPot(POT_A);
    expect(loaded?.token).toBe("USDC");
    expect(loaded?.tokenSacId).toBe(USDC_SAC);
    expect(listPots()).toEqual([
      {
        contractId: POT_A,
        parentPublicKey: "GDVT7MCVHAHR647UAASZCDQ26JGY4MFDS2RZMXLXGG2JWPN55XKWB4KE",
        createdAt: "2026-12-15T10:00:00.000Z",
        token: "USDC",
        role: "owner",
      },
    ]);
  });

  it("reads legacy records without token fields as XLM", () => {
    const { token: _token, tokenSacId: _sac, ...legacy } = makePot(POT_A, "2026-12-15T10:00:00.000Z");
    window.localStorage.setItem(potStorageKey(POT_A), JSON.stringify(legacy));

    const loaded = loadPot(POT_A);
    expect(loaded).not.toBeNull();
    expect(loaded?.token).toBe("XLM");
    expect(loaded?.tokenSacId).toBe(XLM_SAC);
    expect(listPots().map((pot) => pot.token)).toEqual(["XLM"]);
  });

  it("reads an unknown token value as XLM and fills the matching SAC", () => {
    const record = { ...makePot(POT_A, "2026-12-15T10:00:00.000Z"), token: "EURC", tokenSacId: undefined };
    window.localStorage.setItem(potStorageKey(POT_A), JSON.stringify(record));

    const loaded = loadPot(POT_A);
    expect(loaded?.token).toBe("XLM");
    expect(loaded?.tokenSacId).toBe(XLM_SAC);
  });

  it("keeps the exact browser-only warning", () => {
    expect(POT_KEYS_WARNING).toBe(
      "Your pot's keys are stored in this browser only. If you clear browser data, you lose access to this pot.",
    );
  });
});
