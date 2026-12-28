export const RPC_URL = "https://soroban-testnet.stellar.org";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
// Circle testnet USDC. The issuer is the classic asset issuer; the SAC is the
// contract the app invokes for balances and transfers.
export const USDC_CODE = "USDC";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
// Hardened QuantaVault (read-only reference for caps reads; do not hard-code
// as "the" user pot). Previous demo contracts:
// CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7
// CBCQV5Z2DRQ4YGVNAAQGO7LAVZY5FOLVEOLJMXDYWHXQIDTXV2VV2KPV
export const REFERENCE_CONTRACT_ID = "CAI75OQGGB6KNVXKOBDIHQYKJN2K4KCSSIOVKPZEOOE3SBIEDNAPHF3G";
// Pre-uploaded hardened QuantaVault WASM hash (testnet). See config/wasm.json.
// Previous WASM hash: b31c13e51e06fc46a77c81333134708a68f98604ddbba1fda6b547bf0e61301e
export const QUANTA_VAULT_WASM_HASH = "9a8f6e6ed97de4f6f808f66f46f3b56ce81ee8d7b38d421896fa527f0e257a11";


export function explorerTx(hash: string) {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}
export function explorerContract(id: string) {
  return `https://stellar.expert/explorer/testnet/contract/${id}`;
}
