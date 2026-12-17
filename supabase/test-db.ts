// Test helper: an in-memory Postgres (PGlite + pgcrypto) with Supabase's
// "extensions" schema and API roles, loaded with schema.sql and seed.sql.
import { readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

export const schemaSql = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
export const seedSql = readFileSync(new URL("./seed.sql", import.meta.url), "utf8");
export const migration002Sql = readFileSync(new URL("./migration_002.sql", import.meta.url), "utf8");

export async function createSupabaseLikeDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema if not exists extensions;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `);
  return db;
}

export async function createSeededDb(): Promise<PGlite> {
  const db = await createSupabaseLikeDb();
  await db.exec(schemaSql);
  await db.exec(seedSql);
  return db;
}
