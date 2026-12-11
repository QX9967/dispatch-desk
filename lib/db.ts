import { PGlite } from "@electric-sql/pglite";
import { Pool, type PoolClient } from "pg";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export type Sql = {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

type Database = Sql & { transaction<T>(run: (tx: Sql) => Promise<T>): Promise<T> };

export const dataDir = resolve(/* turbopackIgnore: true */ process.env.APP_DATA_DIR || ".data");
const globals = globalThis as typeof globalThis & { dispatchDb?: Promise<Database> };

function pgQuery(client: Pool | PoolClient): Sql {
  return {
    async query<T>(sql: string, params?: unknown[]) {
      const result = await client.query(sql, params);
      return { rows: result.rows as T[] };
    },
  };
}

async function initialize(): Promise<Database> {
  const schema = await readFile(join(process.cwd(), "lib/schema.sql"), "utf8");
  if (!process.env.DATABASE_URL) {
    if (process.env.NODE_ENV === "production" && process.env.APP_LOCAL_MODE !== "1") {
      throw new Error("DATABASE_URL is required in production");
    }
    await mkdir(dataDir, { recursive: true });
    const local = await PGlite.create(join(dataDir, "postgres"));
    await local.exec(schema);
    return { query: local.query.bind(local), transaction: local.transaction.bind(local) };
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 8, connectionTimeoutMillis: 5000 });
  pool.on("error", error => console.error("Idle database connection failed", error));
  const client = await pool.connect().catch(async error => {
    await pool.end();
    throw error;
  });
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(7623091)");
    await client.query(schema);
    await client.query("COMMIT");
  } catch (error) {
    client.release(true);
    void pool.end();
    throw error;
  }
  client.release();
  return {
    ...pgQuery(pool),
    async transaction(run) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const value = await run(pgQuery(client));
        await client.query("COMMIT");
        return value;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

export function db() {
  globals.dispatchDb ??= initialize().catch((error) => {
    globals.dispatchDb = undefined;
    throw error;
  });
  return globals.dispatchDb;
}

export async function first<T>(sql: Sql, query: string, params?: unknown[]) {
  return (await sql.query<T>(query, params)).rows[0];
}
