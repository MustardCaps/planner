import { createHash } from 'node:crypto';
import { statements, type PoolLike } from '../storage/postgres.js';

const md5 = (s: string) => createHash('md5').update(s).digest('hex');

/**
 * An in-process stand-in for a Postgres pool. It recognises the exact statements the adapter runs
 * (see `statements()`), and does what Postgres does for each. Every one runs to completion before
 * the next starts, as a single SQL statement is atomic in Postgres.
 */
export class FakePool implements PoolLike {
  readonly rows = new Map<string, { data: string; etag: string; updated_by: string }>();
  readonly queries: string[] = [];
  private readonly sql: ReturnType<typeof statements>;

  constructor(table = 'planner_docs') {
    this.sql = statements(table);
  }

  async query(text: string, v: unknown[] = []): Promise<{ rows: Record<string, string>[] }> {
    this.queries.push(text);
    const [key, second, third, fourth] = v as string[];
    const sql = this.sql;
    switch (text) {
      case sql.create:
        return { rows: [] };
      case sql.get: {
        const row = this.rows.get(key!);
        return { rows: row ? [{ data: row.data, etag: row.etag }] : [] };
      }
      case sql.upsert:
        return { rows: [{ etag: this.set(key!, second!, third!) }] };
      case sql.insertNew:
        return { rows: this.rows.has(key!) ? [] : [{ etag: this.set(key!, second!, third!) }] };
      case sql.updateIf:
        return {
          rows:
            this.rows.get(key!)?.etag === third ? [{ etag: this.set(key!, second!, fourth!) }] : [],
        };
      case sql.append:
        this.set(key!, (this.rows.get(key!)?.data ?? '') + second!, third!);
        return { rows: [] };
      case sql.list:
        return {
          rows: [...this.rows.keys()]
            .filter((k) => k.startsWith(key!))
            .sort()
            .map((k) => ({ key: k })),
        };
      case sql.move: {
        const moved = this.rows.get(key!);
        if (!moved) return { rows: [] };
        this.rows.delete(key!);
        return { rows: [{ etag: this.set(second!, moved.data, third!) }] };
      }
      case sql.delete:
        this.rows.delete(key!);
        return { rows: [] };
      default:
        throw new Error(`FakePool does not know this statement: ${text}`);
    }
  }

  private set(key: string, data: string, by: string): string {
    const etag = md5(data);
    this.rows.set(key, { data, etag, updated_by: by });
    return etag;
  }
}
