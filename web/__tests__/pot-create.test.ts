// @vitest-environment node
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { createPot, type CreateProgress, type GeneratedKeys } from "@/lib/createPot";
import { bytesToHex } from "@/lib/payload";

const CONTRACT_ID = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
const DEPLOY_HASH = "a".repeat(64);
const INIT_HASH = "b".repeat(64);
const ADD_HASH = "c".repeat(64);
const CAPS = {
  perTx: BigInt(100000000),
  perPeriod: BigInt(300000000),
  periodS: BigInt(86400),
  ledger: 6266000,
};

function makeKeys(): GeneratedKeys {
  return {
    parent: Keypair.random(),
    guardian: Keypair.random(),
    opsEd: Keypair.random(),
    guardianMlDsaPublicKey: new Uint8Array(1952).fill(7),
    guardianMlDsaSecretKey: new Uint8Array(4032).fill(9),
  };
}

describe("browser pot creation", () => {
  it("orchestrates funding, deploy, initialize and the ML-DSA slot with public data only", async () => {
    const keys = makeKeys();
    const progress: CreateProgress[] = [];
    const funded: string[] = [];
    const deployCalls: { parentPublicKey: string; saltLength: number }[] = [];
    const initializeCalls: Record<string, unknown>[] = [];
    const addSlotCalls: Record<string, unknown>[] = [];

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await createPot({
      onProgress: (event) => progress.push(event),
      deps: {
        generateKeys: async () => keys,
        fundAccount: async (publicKey) => {
          funded.push(publicKey);
        },
        readCaps: async () => CAPS,
        deploy: async ({ parent, salt }) => {
          deployCalls.push({ parentPublicKey: parent.publicKey(), saltLength: salt.length });
          return { hash: DEPLOY_HASH, contractId: CONTRACT_ID };
        },
        initialize: async (params) => {
          initializeCalls.push({
            contractId: params.contractId,
            owner: params.owner,
            guardian: params.guardian,
            opsEdPublicKeyHex: bytesToHex(params.opsEdPublicKey),
            perTx: params.perTx.toString(),
            perPeriod: params.perPeriod.toString(),
            signerPublicKey: params.signer.publicKey(),
          });
          return { hash: INIT_HASH };
        },
        addKeySlot: async (params) => {
          addSlotCalls.push({
            contractId: params.contractId,
            guardianPublicKey: params.guardianPublicKey,
            mlDsaPublicKeyHex: bytesToHex(params.mlDsaPublicKey),
            guardianSignerPublicKey: params.guardian.publicKey(),
          });
          return { hash: ADD_HASH };
        },
        readKeySlots: async () => [
          {
            id: 0,
            scheme: "Ed25519",
            purpose: "Ops",
            pubkeyHex: bytesToHex(keys.opsEd.rawPublicKey()),
            active: true,
            createdS: 1,
          },
          {
            id: 1,
            scheme: "MlDsa65",
            purpose: "Ops",
            pubkeyHex: bytesToHex(keys.guardianMlDsaPublicKey),
            active: true,
            createdS: 1,
          },
        ],
        now: () => new Date("2026-12-15T10:00:00.000Z"),
        salt: new Uint8Array(32).fill(3),
      },
    });

    expect(result.contractId).toBe(CONTRACT_ID);
    expect(result.parentPublicKey).toBe(keys.parent.publicKey());
    expect(result.guardianPublicKey).toBe(keys.guardian.publicKey());
    expect(result.opsEdPublicKey).toBe(keys.opsEd.publicKey());
    expect(result.mlSlotId).toBe(1);
    expect(result.parentSecret).toBe(keys.parent.secret());
    expect(result.guardianEdSecret).toBe(keys.guardian.secret());
    expect(result.guardianMlDsaSecretHex).toBe(bytesToHex(keys.guardianMlDsaSecretKey));
    expect(result.opsEdSecret).toBe(keys.opsEd.secret());
    expect(result.createdAt).toBe("2026-12-15T10:00:00.000Z");
    expect(result.deployHash).toBe(DEPLOY_HASH);
    expect(result.initializeHash).toBe(INIT_HASH);
    expect(result.addSlotHash).toBe(ADD_HASH);
    expect(result.token).toBe("XLM");

    expect(funded).toEqual([keys.parent.publicKey(), keys.guardian.publicKey()]);
    expect(deployCalls).toEqual([{ parentPublicKey: keys.parent.publicKey(), saltLength: 32 }]);
    expect(initializeCalls).toEqual([
      {
        contractId: CONTRACT_ID,
        owner: keys.parent.publicKey(),
        guardian: keys.guardian.publicKey(),
        opsEdPublicKeyHex: bytesToHex(keys.opsEd.rawPublicKey()),
        perTx: "100000000",
        perPeriod: "300000000",
        signerPublicKey: keys.parent.publicKey(),
      },
    ]);
    expect(addSlotCalls).toEqual([
      {
        contractId: CONTRACT_ID,
        guardianPublicKey: keys.guardian.publicKey(),
        mlDsaPublicKeyHex: bytesToHex(keys.guardianMlDsaPublicKey),
        guardianSignerPublicKey: keys.guardian.publicKey(),
      },
    ]);

    expect(progress.filter((event) => event.status === "done" && event.hash).map((event) => event.hash)).toEqual([
      DEPLOY_HASH,
      INIT_HASH,
      ADD_HASH,
    ]);

    // No secret is ever part of a network-facing value, and no request was made.
    const networkFacing = JSON.stringify({ funded, deployCalls, initializeCalls, addSlotCalls });
    for (const secret of [keys.parent.secret(), keys.guardian.secret(), keys.opsEd.secret(), bytesToHex(keys.guardianMlDsaSecretKey)]) {
      expect(networkFacing).not.toContain(secret);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("stops at the first real failure and never reaches the later steps", async () => {
    const keys = makeKeys();
    const initialize = vi.fn();
    const addKeySlot = vi.fn();

    await expect(
      createPot({
        deps: {
          generateKeys: async () => keys,
          fundAccount: async () => {},
          readCaps: async () => CAPS,
          deploy: async () => {
            throw new Error("Deploy simulation error: HostError: Error(WasmVm, InvalidAction)");
          },
          initialize,
          addKeySlot,
          readKeySlots: async () => [],
          salt: new Uint8Array(32),
        },
      }),
    ).rejects.toThrow("Deploy simulation error: HostError: Error(WasmVm, InvalidAction)");

    expect(initialize).not.toHaveBeenCalled();
    expect(addKeySlot).not.toHaveBeenCalled();
  });

  it("adds the USDC trustline before deploy only when USDC is chosen", async () => {
    const keys = makeKeys();
    const progress: CreateProgress[] = [];
    const order: string[] = [];
    const addTrustline = vi.fn(async () => {
      return { hash: "d".repeat(64) };
    });

    const result = await createPot({
      token: "USDC",
      onProgress: (event) => {
        progress.push(event);
        if (event.status === "done" && event.hash) order.push(event.step);
      },
      deps: {
        generateKeys: async () => keys,
        fundAccount: async () => {},
        readCaps: async () => CAPS,
        addTrustline,
        deploy: async () => {
          return { hash: DEPLOY_HASH, contractId: CONTRACT_ID };
        },
        initialize: async () => ({ hash: INIT_HASH }),
        addKeySlot: async () => ({ hash: ADD_HASH }),
        readKeySlots: async () => [
          {
            id: 1,
            scheme: "MlDsa65",
            purpose: "Ops",
            pubkeyHex: bytesToHex(keys.guardianMlDsaPublicKey),
            active: true,
            createdS: 1,
          },
        ],
        salt: new Uint8Array(32),
      },
    });

    expect(result.token).toBe("USDC");
    expect(addTrustline).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["trustline", "deploy", "initialize", "addKeySlot"]);
    const trustlineEvent = progress.find((event) => event.step === "trustline" && event.status === "done");
    expect(trustlineEvent?.hash).toBe("d".repeat(64));
  });

  it("does not add a trustline for an XLM pot", async () => {
    const addTrustline = vi.fn();
    const keys = makeKeys();

    await createPot({
      token: "XLM",
      deps: {
        generateKeys: async () => keys,
        fundAccount: async () => {},
        readCaps: async () => CAPS,
        addTrustline,
        deploy: async () => ({ hash: DEPLOY_HASH, contractId: CONTRACT_ID }),
        initialize: async () => ({ hash: INIT_HASH }),
        addKeySlot: async () => ({ hash: ADD_HASH }),
        readKeySlots: async () => [
          {
            id: 1,
            scheme: "MlDsa65",
            purpose: "Ops",
            pubkeyHex: bytesToHex(keys.guardianMlDsaPublicKey),
            active: true,
            createdS: 1,
          },
        ],
        salt: new Uint8Array(32),
      },
    });

    expect(addTrustline).not.toHaveBeenCalled();
  });

  it("uses user-chosen limits for initialize and rejects limits above the contract maximum", async () => {
    const keys = makeKeys();
    const initializeCalls: { perTx: bigint; perPeriod: bigint }[] = [];
    const slots = async () => [
      {
        id: 1,
        scheme: "MlDsa65",
        purpose: "Ops",
        pubkeyHex: bytesToHex(keys.guardianMlDsaPublicKey),
        active: true,
        createdS: 1,
      },
    ];

    const result = await createPot({
      limits: { perTx: BigInt(50000000), perPeriod: BigInt(120000000) },
      deps: {
        generateKeys: async () => keys,
        fundAccount: async () => {},
        readCaps: async () => CAPS,
        deploy: async () => ({ hash: DEPLOY_HASH, contractId: CONTRACT_ID }),
        initialize: async (params) => {
          initializeCalls.push({ perTx: params.perTx, perPeriod: params.perPeriod });
          return { hash: INIT_HASH };
        },
        addKeySlot: async () => ({ hash: ADD_HASH }),
        readKeySlots: slots,
        salt: new Uint8Array(32),
      },
    });

    expect(initializeCalls).toEqual([{ perTx: BigInt(50000000), perPeriod: BigInt(120000000) }]);
    expect(result.caps.perTx).toBe(BigInt(50000000));
    expect(result.caps.perPeriod).toBe(BigInt(120000000));

    await expect(
      createPot({
        limits: { perTx: BigInt(100000001), perPeriod: BigInt(300000000) },
        deps: {
          generateKeys: async () => makeKeys(),
          fundAccount: async () => {},
          readCaps: async () => CAPS,
          deploy: async () => ({ hash: DEPLOY_HASH, contractId: CONTRACT_ID }),
          initialize: async () => ({ hash: INIT_HASH }),
          addKeySlot: async () => ({ hash: ADD_HASH }),
          readKeySlots: slots,
          salt: new Uint8Array(32),
        },
      }),
    ).rejects.toThrow(/higher than the contract allows/i);
  });
});
