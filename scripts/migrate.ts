import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { env } from "../src/config/env.js";

// Migration files live in ../migrations, next to this scripts folder.
const migrationsDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "migrations",
);

// Only files like 001_core.sql count. This also skips .gitkeep.
const MIGRATION_FILE = /^\d{3}_[a-z0-9_]+\.sql$/;

async function migrate(): Promise<void> {
  // DIRECT connection: migrations need a private line, not the shared pooler.
  const client = new pg.Client({ connectionString: env.DATABASE_URL_DIRECT });
  await client.connect();

  try {
    // The runner's own record book: which migrations are already applied.
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const files = (await readdir(migrationsDir))
      .filter((file) => MIGRATION_FILE.test(file))
      .sort();

    const applied = await client.query<{ name: string }>(
      "SELECT name FROM schema_migrations",
    );
    const appliedNames = new Set(applied.rows.map((row) => row.name));

    const pending = files.filter((file) => !appliedNames.has(file));

    if (pending.length === 0) {
      console.log("No new migrations. The database is up to date.");
      return;
    }

    for (const file of pending) {
      const sql = await readFile(path.join(migrationsDir, file), "utf8");

      try {
        // Postgres can undo structure changes too, so a half-finished migration leaves nothing behind.
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
          file,
        ]);
        await client.query("COMMIT");
        console.log(`Applied ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `${file} failed and was rolled back. Reason: ${reason}`,
        );
      }
    }
  } finally {
    await client.end();
  }
}

migrate().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Migration stopped: ${message}`);
  process.exitCode = 1;
});
