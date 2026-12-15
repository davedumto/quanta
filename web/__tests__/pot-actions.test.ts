// @vitest-environment node
import { Account, Address, Keypair, Networks, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fundPot, paySchoolFees } from "@/lib/potActions";
import { RPC_URL, USDC_SAC, XLM_SAC } from "@/lib/stellar";

const CONTRACT_ID = "CDLRDILGGVL36FONJNDI7YQVNSHT3KTGXHS2VFFZQAJR6LNSYYCLF4MT";
const ML_SECRET_HEX = "cc".repeat(4032);

/** Reads the invokeContract args out of a submitted envelope. */
function invokeArgs(xdrBase64: string): xdr.ScVal[] {
  const tx = TransactionBuilder.fromXDR(xdrBase64, Networks.TESTNET) as any;
  const op = tx.operations[0];
  const fn = op.func as xdr.HostFunction;
  return fn.invokeContract().args();
}

function simulationSuccess() {
  return {
    _parsed: true,
    latestLedger: 1,
    transactionData: {
      build: () =>
        new xdr.SorobanTransactionData({
          ext: new xdr.SorobanTransactionDataExt(0),
          resources: new xdr.SorobanResources({
            footprint: new xdr.LedgerFootprint({ readOnly: [], readWrite: [] }),
            instructions: 0,
            diskReadBytes: 0,
            writeBytes: 0,
          }),
          resourceFee: xdr.Int64.fromString("0"),
        }),
    },
    minResourceFee: "100",
    result: { auth: [], retval: xdr.ScVal.scvVoid() },
    events: [],
  };
}

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as any;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pot funding", () => {
  it("rebuilds the transfer on the sequence number left after the USDC top-up", async () => {
    let sequence = "5";
    const sent: any[] = [];
    const server = {
      getAccount: async (publicKey: string) => new Account(publicKey, sequence),
      simulateTransaction: async () => simulationSuccess(),
      sendTransaction: async (tx: any) => {
        sent.push(tx);
        return { status: "PENDING", hash: "a".repeat(64) };
      },
      getLatestLedger: async () => ({ sequence: 1 }),
    };
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ result: { status: "SUCCESS" } })));

    const result = await fundPot({
      contractId: CONTRACT_ID,
      parentSecret: Keypair.random().secret(),
      token: "USDC",
      tokenSacId: USDC_SAC,
      deps: {
        server,
        topUpUsdc: async () => {
          sequence = "6"; // the swap consumed one sequence number
          return { label: "top up", hash: "e".repeat(64), explorer: "https://example.test/tx/ee" };
        },
        readTokenBalance: async () => BigInt(0),
      },
    });

    expect(result.status).toBe("SUCCESS");
    expect(result.prep?.hash).toBe("e".repeat(64));
    expect(sent).toHaveLength(1);
    expect(sent[0].sequence).toBe("7");
  });
});

describe("school-fee payment", () => {
  it("refuses to submit when simulation fails", async () => {
    const sendTransaction = vi.fn();
    const server = {
      getAccount: async (publicKey: string) => new Account(publicKey, "1"),
      simulateTransaction: async () => ({ error: "HostError: Error(WasmVm, InvalidAction) — Unauthorized" }),
      sendTransaction,
      getLatestLedger: async () => ({ sequence: 1 }),
    };

    const result = await paySchoolFees({
      contractId: CONTRACT_ID,
      parentSecret: Keypair.random().secret(),
      opsEdSecret: Keypair.random().secret(),
      guardianMlDsaSecretHex: ML_SECRET_HEX,
      mlSlotId: 1,
      token: "XLM",
      tokenSacId: XLM_SAC,
      deps: {
        server,
        friendbot: async () => {},
        signMlDsa: () => new Uint8Array(3309),
      },
    });

    expect(sendTransaction).not.toHaveBeenCalled();
    expect(result.submitted).toBe(false);
    expect(result.status).toBe("FAILED");
    expect(result.hash).toBeUndefined();
    expect(result.error).toMatch(/simulation error/i);
    expect(result.error).toContain("HostError");
  });

  it("never puts secrets in the signed transaction or any request", async () => {
    const parentSecret = Keypair.random().secret();
    const opsEdSecret = Keypair.random().secret();
    const sentXdr: string[] = [];
    const friendbot = vi.fn(async (_publicKey: string) => {});

    const server = {
      getAccount: async (publicKey: string) => new Account(publicKey, "1"),
      simulateTransaction: async () => simulationSuccess(),
      sendTransaction: async (tx: any) => {
        sentXdr.push(tx.toXDR("base64"));
        return { status: "PENDING", hash: "f".repeat(64) };
      },
      getLatestLedger: async () => ({ sequence: 1 }),
    };

    const fetchMock = vi.fn(async (_url: string) => jsonResponse({ result: { status: "SUCCESS" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await paySchoolFees({
      contractId: CONTRACT_ID,
      parentSecret,
      opsEdSecret,
      guardianMlDsaSecretHex: ML_SECRET_HEX,
      mlSlotId: 1,
      token: "XLM",
      tokenSacId: XLM_SAC,
      deps: {
        server,
        friendbot,
        signMlDsa: () => new Uint8Array(3309),
        readBalance: async () => BigInt(100150000000),
        readAccumulator: async () => BigInt(150000000),
        pollIntervalMs: 0,
      },
    });

    expect(result.status).toBe("SUCCESS");
    expect(result.submitted).toBe(true);
    expect(result.hash).toBe("f".repeat(64));
    expect(result.accumulator).toBe(BigInt(150000000));
    expect(result.schoolPublicKey).toMatch(/^G[A-Z2-7]{55}$/);

    expect(friendbot).toHaveBeenCalledTimes(1);
    expect(friendbot.mock.calls[0][0]).toMatch(/^G[A-Z2-7]{55}$/);

    expect(sentXdr).toHaveLength(1);
    for (const secret of [parentSecret, opsEdSecret, ML_SECRET_HEX]) {
      expect(sentXdr[0]).not.toContain(secret);
    }

    // The contract does not derive the token from the payload for the actual
    // transfer, so the app must pass the same SAC it encoded and stored.
    const args = invokeArgs(sentXdr[0]);
    const payloadBytes = Buffer.from(args[0].bytes());
    expect(payloadBytes).toHaveLength(139);
    expect(payloadBytes[33]).toBe(0x01);
    expect(payloadBytes.subarray(34, 66)).toEqual(Buffer.from(StrKey.decodeContract(XLM_SAC)));
    expect(Address.fromScVal(args[1]).toString()).toBe(XLM_SAC);

    expect(fetchMock).toHaveBeenCalled();
    for (const [url] of fetchMock.mock.calls) {
      expect(String(url)).toBe(RPC_URL);
    }
    const requestBodies = JSON.stringify(fetchMock.mock.calls);
    for (const secret of [parentSecret, opsEdSecret, ML_SECRET_HEX]) {
      expect(requestBodies).not.toContain(secret);
    }
  });

  it("passes the stored USDC SAC and adds the school trustline first", async () => {
    const sentXdr: string[] = [];
    const server = {
      getAccount: async (publicKey: string) => new Account(publicKey, "1"),
      simulateTransaction: async () => simulationSuccess(),
      sendTransaction: async (tx: any) => {
        sentXdr.push(tx.toXDR("base64"));
        return { status: "PENDING", hash: "a".repeat(64) };
      },
      getLatestLedger: async () => ({ sequence: 1 }),
    };
    const fetchMock = vi.fn(async (_url: string) => jsonResponse({ result: { status: "SUCCESS" } }));
    vi.stubGlobal("fetch", fetchMock);
    const addSchoolUsdcTrustline = vi.fn(async () => ({
      label: "USDC trustline for the school account (needed to receive USDC)",
      hash: "b".repeat(64),
      explorer: `https://stellar.expert/explorer/testnet/tx/${"b".repeat(64)}`,
    }));

    const result = await paySchoolFees({
      contractId: CONTRACT_ID,
      parentSecret: Keypair.random().secret(),
      opsEdSecret: Keypair.random().secret(),
      guardianMlDsaSecretHex: ML_SECRET_HEX,
      mlSlotId: 1,
      token: "USDC",
      tokenSacId: USDC_SAC,
      deps: {
        server,
        friendbot: async () => {},
        signMlDsa: () => new Uint8Array(3309),
        readBalance: async () => BigInt(150000000),
        readAccumulator: async () => BigInt(150000000),
        addSchoolUsdcTrustline,
        pollIntervalMs: 0,
      },
    });

    expect(result.status).toBe("SUCCESS");
    expect(addSchoolUsdcTrustline).toHaveBeenCalledTimes(1);
    expect(result.prep?.hash).toBe("b".repeat(64));
    expect(sentXdr).toHaveLength(1);

    const args = invokeArgs(sentXdr[0]);
    const payloadBytes = Buffer.from(args[0].bytes());
    expect(payloadBytes[33]).toBe(0x01);
    expect(payloadBytes.subarray(34, 66)).toEqual(Buffer.from(StrKey.decodeContract(USDC_SAC)));
    expect(Address.fromScVal(args[1]).toString()).toBe(USDC_SAC);
    expect(payloadBytes.subarray(34, 66)).not.toEqual(Buffer.from(StrKey.decodeContract(XLM_SAC)));
  });
});
