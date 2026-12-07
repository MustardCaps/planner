import { createHash } from 'node:crypto';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

const etagOf = (data: string) => createHash('sha1').update(data).digest('hex').slice(0, 16);

/** In-memory storage for tests, with fault injection: fail the Nth write. */
export class MemoryStorage implements Storage {
  private docs = new Map<string, string>();
  private writes = 0;
  private failAt: number | null = null;

  /** Make the Nth write from now (1 = the next one) throw. Applies to put, append, move, delete. */
  failNthWrite(n: number): void {
    this.writes = 0;
    this.failAt = n;
  }

  private beforeWrite(): void {
    this.writes += 1;
    if (this.failAt !== null && this.writes === this.failAt) {
      this.failAt = null;
      throw new Error('Injected storage failure');
    }
  }

  async get(key: string): Promise<StoredDoc | null> {
    const data = this.docs.get(key);
    return data === undefined ? null : { data, etag: etagOf(data) };
  }

  async put(key: string, data: string, options: PutOptions = {}): Promise<{ etag: string }> {
    this.beforeWrite();
    const current = this.docs.get(key);
    if (options.ifNoneMatch === '*' && current !== undefined) throw new ConflictError();
    if (
      options.ifMatch !== undefined &&
      (current === undefined || etagOf(current) !== options.ifMatch)
    ) {
      throw new ConflictError();
    }
    this.docs.set(key, data);
    return { etag: etagOf(data) };
  }

  async append(key: string, line: string): Promise<void> {
    this.beforeWrite();
    this.docs.set(key, (this.docs.get(key) ?? '') + line.replace(/\n+$/, '') + '\n');
  }

  async list(prefix: string): Promise<string[]> {
    return [...this.docs.keys()].filter((k) => k.startsWith(prefix)).sort();
  }

  async move(from: string, to: string): Promise<void> {
    this.beforeWrite();
    const data = this.docs.get(from);
    if (data === undefined) throw new Error(`No such key: ${from}`);
    this.docs.set(to, data);
    this.docs.delete(from);
  }

  async delete(key: string): Promise<void> {
    this.beforeWrite();
    this.docs.delete(key);
  }
}
