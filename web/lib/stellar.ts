export const RPC_URL = "https://soroban-testnet.stellar.org";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
// Circle testnet USDC. The issuer is the classic asset issuer; the SAC is the
// contract the app invokes for balances and transfers.
export const USDC_CODE = "USDC";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
// Patched QuantaVault (read-only reference for caps reads; do not hard-code as
// "the" user pot). Previous demo contract:
// CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX
export const REFERENCE_CONTRACT_ID = "CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7";
// Pre-uploaded patched QuantaVault WASM hash (testnet). See config/wasm.json.
// Previous WASM hash: 99467d0d0c6cb348c8cba4c0d53155692b868badd9912d4288bf31cf1fcaa9bb
export const QUANTA_VAULT_WASM_HASH = "b31c13e51e06fc46a77c81333134708a68f98604ddbba1fda6b547bf0e61301e";


export function explorerTx(hash: string) {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}
export function explorerContract(id: string) {
  return `https://stellar.expert/explorer/testnet/contract/${id}`;
}
