#!/usr/bin/env node
/**
 * token-diag.mjs — Diagnose InvalidAction by simulating spend via stellar-sdk RPC.
 */
import { sha512 } from "@noble/hashes/sha512.js";
import * as ed from "@noble/ed25519";
import { buildPayload, signEd25519 } from "../tools/sign.mjs";
import {
  Keypair, rpc as SorobanRpc, TransactionBuilder, Networks, Operation,
  xdr, Address, nativeToScVal, StrKey
} from "@stellar/stellar-sdk";

ed.etc.sha512Sync = (...msgs) => sha512(ed.etc.concatBytes(...msgs));

const CONTRACT_ID = "CD6X6COY42UGD26AM5F5IZSQR634X6XVG5ZYYGCBPR3KPZ5HZ7FHULK6";
const XLM_SAC    = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC_SAC   = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const ownerKp    = Keypair.fromSecret("SCVDXQOSXKNR7WB7B4ZY5A324TLPZQAAPBLFVDNDZITLAWXMR5MSRKYO");
const ownerPk    = ownerKp.publicKey();
const opsEdSeed  = Buffer.from("6333c9b41bf6254ffc22b0a3022273564d88d206c1f25a78ab047abdde5bd7d2", "hex");
const server     = new SorobanRpc.Server("https://soroban-testnet.stellar.org");

async function simulateSpend(label, tokenId, nonce) {
  console.log(`\n=== ${label} (nonce ${nonce}) ===`);
  const expiry = BigInt(Math.floor(Date.now()/1000)) + 300n;
  const payload = buildPayload(CONTRACT_ID, 0n, 10_000_000n, XLM_SAC, ownerPk, nonce, expiry);
  const edSig = signEd25519(opsEdSeed, payload);

  // Build ScVal arguments
  // Contract param order: payload, token_id, recipient, ops_ed_sig, ml_slot_id, ml_sig, owner_ed_sig
  const args = [
    xdr.ScVal.scvBytes(Buffer.from(payload)),               // payload: Bytes
    Address.contract(StrKey.decodeContract(tokenId)).toScVal(), // token_id: Address
    Address.account(ownerKp.rawPublicKey()).toScVal(),      // recipient: Address
    nativeToScVal(Buffer.from(edSig), { type: "bytes" }),   // ops_ed_sig: Option<BytesN<64>>
    xdr.ScVal.scvVoid(),                                    // ml_slot_id: Option<u32> = None
    xdr.ScVal.scvVoid(),                                    // ml_sig: Option<Bytes> = None
    xdr.ScVal.scvVoid(),                                    // owner_ed_sig: Option<BytesN<64>> = None
  ];

  console.log("  args count:", args.length);
  console.log("  args[0] (payload):", JSON.stringify(args[0]).slice(0, 60));
  console.log("  args[1] (token_id):", JSON.stringify(args[1]).slice(0, 60));
  console.log("  args[3] (ops_ed_sig):", JSON.stringify(args[3]).slice(0, 60));

  const sourceAcc = await server.getAccount(ownerPk);
  const tx = new TransactionBuilder(sourceAcc, {
    fee: "1000000", networkPassphrase: Networks.TESTNET,
  }).addOperation(Operation.invokeContractFunction({
    contract: CONTRACT_ID,
    function: "spend",
    args,
  })).setTimeout(300).build();

  const sim = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(sim)) {
    console.log("  SIMULATION ERROR:", sim.error);
    return;
  }
  if (SorobanRpc.Api.isSimulationSuccess(sim)) {
    console.log("  SIMULATION SUCCESS");
    return;
  }
  console.log("  SIMULATION UNKNOWN:", JSON.stringify(sim).slice(0, 300));
}

await simulateSpend("Positive: XLM payload + XLM token_id", XLM_SAC, 2001n);
await simulateSpend("Negative: XLM payload + USDC token_id", USDC_SAC, 2002n);
