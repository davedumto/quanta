import { createClient, type Client } from "@libsql/client";

// Server-only database access. Credentials are read here, on the server,
// from TURSO_DATABASE_URL / TURSO_AUTH_TOKEN (never NEXT_PUBLIC_*).
// Without them, development falls back to a local file database.

export const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS pots (
  pot_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token TEXT NOT NULL CHECK (token IN ('XLM', 'USDC')),
  token_sac_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  owner_public_key TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  pot_id TEXT NOT NULL REFERENCES pots(pot_id),
  public_key TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'guardian', 'member')),
  display_name TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (pot_id, public_key)
);

CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY,
  pot_id TEXT NOT NULL REFERENCES pots(pot_id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'guardian', 'member')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  tx_hash TEXT PRIMARY KEY,
  pot_id TEXT NOT NULL REFERENCES pots(pot_id),
  kind TEXT NOT NULL CHECK (kind IN ('fund', 'spend')),
  amount_units TEXT NOT NULL,
  token TEXT NOT NULL CHECK (token IN ('XLM', 'USDC')),
  from_address TEXT NOT NULL,
  to_address TEXT,
  purpose TEXT,
  funded_by_name TEXT,
  ledger INTEGER NOT NULL,
  confirmed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nonces (
  nonce TEXT PRIMARY KEY,
  owner_public_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_members_pot ON members(pot_id);
CREATE INDEX IF NOT EXISTS idx_invites_pot ON invites(pot_id);
CREATE INDEX IF NOT EXISTS idx_payments_pot ON payments(pot_id);
CREATE TABLE IF NOT EXISTS pending_payments (
  id TEXT PRIMARY KEY,
  pot_id TEXT NOT NULL REFERENCES pots(pot_id),
  amount_units TEXT NOT NULL,
  token TEXT NOT NULL CHECK (token IN ('XLM', 'USDC')),
  purpose TEXT,
  requested_by TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'executed', 'rejected')),
  approved_by TEXT,
  approved_at TEXT,
  tx_hash TEXT,
  created_at TEXT NOT NULL,
  recipient_public_key TEXT,
  payload_hex TEXT,
  guardian_ml_sig_hex TEXT,
  guardian_ml_slot_id INTEGER
);

CREATE INDEX IF NOT EXISTS idx_pending_pot ON pending_payments(pot_id);

-- Columns added for guardian-signed over-limit payments (idempotent for
-- fresh databases via the CREATE above; ALTERs below apply to existing ones
-- and are tolerated by the migration runner when already present).
ALTER TABLE pending_payments ADD COLUMN recipient_public_key TEXT;
ALTER TABLE pending_payments ADD COLUMN payload_hex TEXT;
ALTER TABLE pending_payments ADD COLUMN guardian_ml_sig_hex TEXT;
ALTER TABLE pending_payments ADD COLUMN guardian_ml_slot_id INTEGER;


`;

let cached: Client | null = null;

export function getDb(): Client {
  if (cached) return cached;
  const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
  cached = createClient({ url, authToken });
  return cached;
}

/** Applies the idempotent migration. Safe to call repeatedly. */
export async function runMigration(client: Client = getDb()): Promise<void> {
  // Statement-by-statement so ADD COLUMN migrations stay idempotent on
  // databases that already have the columns.
  const withoutComments = MIGRATION_SQL.split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  for (const statement of withoutComments.split(";")) {
    const trimmed = statement.trim();
    if (!trimmed) continue;
    try {
      await client.execute(trimmed);
    } catch (error) {
      if (!/duplicate column/i.test(error instanceof Error ? error.message : String(error))) throw error;
    }
  }
}
