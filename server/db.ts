import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { SQL } from "bun";

/**
 * The database: standard Postgres through Bun's built-in SQL client, nothing
 * host-specific. Migrations are plain SQL files in server/migrations/, applied
 * in order once each, under a lock so two servers starting together don't race.
 */

export type Sql = SQL;

const MIGRATIONS = join(import.meta.dir, "migrations");
/** Any fixed number: the advisory lock migrations take. */
const MIGRATION_LOCK = 4_317_001;

export function connect(url: string): Sql {
  return new SQL(url);
}

/** Applies migrations not yet applied. Returns the names applied now. */
export async function migrate(sql: Sql): Promise<string[]> {
  const files = (await readdir(MIGRATIONS)).filter((name) => name.endsWith(".sql")).sort();
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(${MIGRATION_LOCK})`;
    await tx`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`;
    const done = new Set(
      (await tx`SELECT name FROM schema_migrations`).map((row: { name: string }) => row.name),
    );
    const applied: string[] = [];
    for (const name of files) {
      if (done.has(name)) continue;
      await tx.unsafe(await Bun.file(join(MIGRATIONS, name)).text());
      await tx`INSERT INTO schema_migrations (name) VALUES (${name})`;
      applied.push(name);
    }
    return applied;
  });
}
