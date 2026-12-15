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
await client.executeMultiple(sql);
console.log(`Migration applied to ${url.startsWith("file:") ? "local database" : "Turso database"}.`);
client.close();
