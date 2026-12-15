import { createClient } from "@libsql/client";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Applies db/migration.sql against TURSO_DATABASE_URL (or file:./local.db).
// Usage: node db/migrate.mjs   (run from the web/ directory)
const here = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(resolve(here, "migration.sql"), "utf8");
const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

const client = createClient({ url, authToken });
// Run statement-by-statement so ADD COLUMN migrations stay idempotent on
// databases that already have the columns.
const sqlWithoutComments = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");
for (const statement of sqlWithoutComments.split(";")) {
  const trimmed = statement.trim();
  if (!trimmed) continue;
  try {
    await client.execute(trimmed);
  } catch (error) {
    if (!/duplicate column/i.test(String(error?.message ?? error))) throw error;
  }
}
console.log(`Migration applied to ${url.startsWith("file:") ? "local database" : "Turso database"}.`);
client.close();
