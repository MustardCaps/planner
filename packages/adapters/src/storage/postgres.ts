import { z } from 'zod';
import { loadSdk, requireEnv } from '../env.js';
import { lazyStorage } from './lazy.js';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

export const postgresOptions = z.object({
  /** Name of the env var holding the connection string. */
  connectionStringEnv: z.string().min(1),
  table: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/, 'Use lower-case letters, digits and underscores')
    .default('planner_docs'),
  ssl: z.boolean().default(false),
  /** Written to the `updated_by` column. */
  updatedBy: z.string().default('planner-api'),
  /** Create the table on first use. Turn off when a DBA owns the schema. */
  createTable: z.boolean().default(true),
});

/** The slice of pg.Pool that we use (so tests can stand in for it). */
export interface PoolLike {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, string>[] }>;
}

/**
 * Every statement the adapter runs. Exported so a company building its own SQL adapter, and the
 * test fake, can see exactly what the contract needs. `etag` is `md5(data)`, computed in the
 * database so that an append (one statement) keeps it right.
 */
export function statements(t: string) {
  const row = `($1::text, $2::text, md5($2::text), $3::text)`;
  const takeOver = `data = EXCLUDED.data, etag = EXCLUDED.etag, updated_at = now(), updated_by = EXCLUDED.updated_by`;
  return {
    create: `CREATE TABLE IF NOT EXISTS ${t} (key text PRIMARY KEY, data text NOT NULL, etag text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), updated_by text NOT NULL)`,
    get: `SELECT data, etag FROM ${t} WHERE key = $1`,
    upsert: `INSERT INTO ${t} (key, data, etag, updated_by) VALUES ${row} ON CONFLICT (key) DO UPDATE SET ${takeOver} RETURNING etag`,
    insertNew: `INSERT INTO ${t} (key, data, etag, updated_by) VALUES ${row} ON CONFLICT (key) DO NOTHING RETURNING etag`,
    updateIf: `UPDATE ${t} SET data = $2::text, etag = md5($2::text), updated_at = now(), updated_by = $4::text WHERE key = $1 AND etag = $3 RETURNING etag`,
    append: `INSERT INTO ${t} (key, data, etag, updated_by) VALUES ${row} ON CONFLICT (key) DO UPDATE SET data = ${t}.data || EXCLUDED.data, etag = md5(${t}.data || EXCLUDED.data), updated_at = now(), updated_by = EXCLUDED.updated_by`,
    list: `SELECT key FROM ${t} WHERE starts_with(key, $1::text) ORDER BY key`,
    move: `WITH moved AS (DELETE FROM ${t} WHERE key = $1 RETURNING data) INSERT INTO ${t} (key, data, etag, updated_by) SELECT $2::text, data, md5(data), $3::text FROM moved ON CONFLICT (key) DO UPDATE SET ${takeOver} RETURNING etag`,
    delete: `DELETE FROM ${t} WHERE key = $1`,
  };
}

/** `postgres`: one row per document; a conditional UPDATE on `etag` makes a put a compare-and-swap. */
export class PostgresStorage implements Storage {
  private readonly sql: ReturnType<typeof statements>;
  private ready: Promise<unknown> | undefined;

  constructor(
    private readonly pool: PoolLike,
    private readonly options: { table: string; updatedBy: string; createTable: boolean },
  ) {
    this.sql = statements(options.table);
  }

  private async q(text: string, values: unknown[] = []) {
    this.ready ??= this.options.createTable
      ? this.pool.query(this.sql.create).catch((e: unknown) => {
          this.ready = undefined;
          throw e;
        })
      : Promise.resolve();
    await this.ready;
    return (await this.pool.query(text, values)).rows;
  }

  async get(key: string): Promise<StoredDoc | null> {
    const row = (await this.q(this.sql.get, [key]))[0];
    return row ? { data: row.data!, etag: row.etag! } : null;
  }

  async put(key: string, data: string, o: PutOptions = {}): Promise<{ etag: string }> {
    const by = this.options.updatedBy;
    const rows =
      o.ifMatch !== undefined
        ? await this.q(this.sql.updateIf, [key, data, o.ifMatch, by])
        : o.ifNoneMatch
          ? await this.q(this.sql.insertNew, [key, data, by])
          : await this.q(this.sql.upsert, [key, data, by]);
    if (!rows[0]) throw new ConflictError();
    return { etag: rows[0].etag! };
  }

  async append(key: string, line: string): Promise<void> {
    await this.q(this.sql.append, [key, line.replace(/\n+$/, '') + '\n', this.options.updatedBy]);
  }

  async list(prefix: string): Promise<string[]> {
    return (await this.q(this.sql.list, [prefix])).map((r) => r.key!);
  }

  async move(from: string, to: string): Promise<void> {
    if (from === to) {
      if (!(await this.get(from))) throw new Error(`No such key: ${from}`);
      return;
    }
    if (!(await this.q(this.sql.move, [from, to, this.options.updatedBy]))[0])
      throw new Error(`No such key: ${from}`);
  }

  async delete(key: string): Promise<void> {
    await this.q(this.sql.delete, [key]);
  }
}

export function postgresStorage(input: unknown, env = process.env): Storage {
  const o = postgresOptions.parse(input);
  const connectionString = requireEnv(o.connectionStringEnv, 'the postgres storage adapter', env);
  return lazyStorage(async () => {
    const mod = await loadSdk('pg', () => import('pg'), 'the postgres storage adapter');
    const Pool = mod.Pool ?? mod.default.Pool;
    return new PostgresStorage(
      new Pool({ connectionString, ssl: o.ssl ? { rejectUnauthorized: true } : undefined }),
      o,
    );
  });
}
