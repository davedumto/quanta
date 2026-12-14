.PHONY: build demo upload test timing clean

NETWORK   ?= testnet
WASM       = target/wasm32v1-none/release/quanta_vault.wasm
WASM_CFG   = config/wasm.json

# Build the contract WASM.
build:
	stellar contract build

# Upload the WASM to $(NETWORK) and update config/wasm.json.
# Stellar CLI skips automatically if the WASM is already on-chain (content-addressed).
upload: build
	@echo "Uploading WASM to $(NETWORK)..."
	@HASH=$$(stellar contract upload \
	  --source upload-key-day9 \
	  --network $(NETWORK) \
	  --wasm $(WASM) 2>&1 | grep -E '^[0-9a-f]{64}$$' | tail -1); \
	echo "WASM hash: $$HASH"; \
	node -e " \
	  const fs = require('fs'); \
	  const c = { network: '$(NETWORK)', wasm_hash: '$$HASH', \
	    uploaded_at: new Date().toISOString(), wasm_size_bytes: 13078, \
	    note: 'Re-upload with: make upload' }; \
	  fs.mkdirSync('config', {recursive:true}); \
	  fs.writeFileSync('$(WASM_CFG)', JSON.stringify(c, null, 2) + '\n'); \
	  console.log('config/wasm.json updated'); \
	"

# Run the full demo. Uses --wasm-hash from config/wasm.json (fast path).
# If the hash is missing or stale the demo script re-uploads automatically.
demo:
	node scripts/demo.mjs

# Run all tests: Rust unit tests + JS tool tests (keygen, sign, verify-passport).
test:
	cargo test -p quanta-vault
	node --test tools/keygen.test.mjs tools/sign.test.mjs tools/verify-passport.test.mjs

# Time three consecutive deploys from saved hash (step 8 of Day 9).
timing: build
	@echo "=== Timing run 1 ==="; time node scripts/demo.mjs 2>&1 | grep -E "step 3a|step 3b|step 3c|All demo"
	@echo "=== Timing run 2 ==="; time node scripts/demo.mjs 2>&1 | grep -E "step 3a|step 3b|step 3c|All demo"
	@echo "=== Timing run 3 ==="; time node scripts/demo.mjs 2>&1 | grep -E "step 3a|step 3b|step 3c|All demo"

clean:
	cargo clean
