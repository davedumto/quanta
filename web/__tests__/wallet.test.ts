import { describe, expect, it } from "vitest";
import { Account, Address, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { buildWalletFundTx, isValidTxHash, pollTxConfirmed } from "@/lib/wallet";

const WALLET = "GBKSH76BUIEIJV2KK5IUA6AFQ5XMEWGDDQPZPVAAGSFH25WPERLXWZRE";
const POT = "CDQIXYDSQ3C6XHMP67AAAODYOYYEVWA2USJFMKH7AJYGX3UKHM74XKDG";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

describe("wallet funding helpers", () => {
  it("validates transaction hashes", () => {
    expect(isValidTxHash("a".repeat(64))).toBe(true);
    expect(isValidTxHash("AB12".repeat(16))).toBe(true);
    expect(isValidTxHash("abc")).toBe(false);
    expect(isValidTxHash("g".repeat(64))).toBe(false);
    expect(isValidTxHash("")).toBe(false);
  });

  it("builds a transfer from the wallet to the pot on the token contract", () => {
    const tx = buildWalletFundTx({
      walletAddress: WALLET,
      potId: POT,
      tokenSacId: USDC_SAC,
      amountUnits: BigInt(200000000),
      sequenceNumber: "41",
    });
    expect(tx.source).toBe(WALLET);
    expect(tx.sequence).toBe("42"); // builder increments the account sequence
    expect(tx.operations).toHaveLength(1);
    const op = tx.operations[0] as unknown as { func: { invokeContract: () => { contractAddress: () => unknown; functionName: () => string; args: () => unknown[] } } };
    const ic = op.func.invokeContract();
    expect(Address.fromScAddress(ic.contractAddress() as never).toString()).toBe(USDC_SAC);
    expect(String(ic.functionName())).toBe("transfer");
    const args = ic.args() as unknown[];
    expect(Address.fromScVal(args[0] as never).toString()).toBe(WALLET);
    expect(Address.fromScVal(args[1] as never).toString()).toBe(POT);
    expect(String(scValToNative(args[2] as never))).toBe("200000000");
  });

  it("polls until the transaction succeeds", async () => {
    const responses = [
      { result: { status: "NOT_FOUND" } },
      { result: { status: "SUCCESS" } },
    ];
    const fetchFn = async () =>
      ({ json: async () => responses.shift() ?? { result: { status: "SUCCESS" } } }) as unknown as Response;
    await expect(
      pollTxConfirmed("a".repeat(64), { sleep: async () => {}, fetchFn: fetchFn as typeof fetch }),
    ).resolves.toBeUndefined();
  });
});
