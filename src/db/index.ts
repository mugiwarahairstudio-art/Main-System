import { createRequire } from "node:module";
import { join } from "node:path";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
/** A db or a transaction, for helpers that accept either. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
/** False only on a Vercel deployment that has no database connected yet. */
export const isDbConfigured = () => Boolean(databaseUrl()) || !process.env.VERCEL;

export const PGLITE_DIR = join(process.cwd(), ".data", "pglite");

function connect(): Db {
  const url = databaseUrl();
  if (url) {
    // Supabase's transaction pooler never answers pipelined queries, so send one at a time per connection.
    // The timeout (seconds) turns any other stalled query into an error instead of a page that never loads.
    const client = postgres(url, { prepare: false, max: 5, idle_timeout: 20, max_pipeline: 1, query_timeout: 20 });
    return drizzle(client, { schema });
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Connect a Postgres database in Vercel.");

  // Local development without Postgres. Loaded at runtime so production never ships it.
  const req = createRequire(join(process.cwd(), "package.json"));
  const { PGlite } = req("@electric-sql/pglite");
  const { btree_gist } = req("@electric-sql/pglite/contrib/btree_gist");
  const { drizzle: drizzlePglite } = req("drizzle-orm/pglite");
  return drizzlePglite(new PGlite(PGLITE_DIR, { extensions: { btree_gist } }), { schema }) as Db;
}

const cache = globalThis as unknown as { __studioDb?: Db };
const instance = () => (cache.__studioDb ??= connect());

/** Connects on first use, so importing this module never needs a database (e.g. during `next build`). */
export const db: Db = new Proxy({} as Db, {
  get(_t, prop) {
    const target = instance();
    const value = Reflect.get(target, prop, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

/** `db.execute()` returns an array on Postgres and `{ rows }` on PGlite. This gives rows on both. */
export async function executeRows<T>(query: Parameters<Db["execute"]>[0], on: DbOrTx = db): Promise<T[]> {
  const result = (await on.execute(query)) as unknown;
  return Array.isArray(result) ? (result as T[]) : (result as { rows: T[] }).rows;
}

/** Postgres error code (e.g. "23505" unique, "23P01" exclusion), looking through Drizzle's wrapper. */
export function pgErrorCode(error: unknown): string | undefined {
  let e = error as { code?: unknown; cause?: unknown } | undefined;
  for (let i = 0; e && i < 5; i++) {
    if (typeof e.code === "string") return e.code;
    e = e.cause as typeof e;
  }
}
