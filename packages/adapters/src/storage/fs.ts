import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

const etagOf = (data: string) => createHash('sha1').update(data).digest('hex').slice(0, 16);

/** One JSON file per key under a directory. A per-key in-process queue makes put atomic. */
export class FsStorage implements Storage {
  private queues = new Map<string, Promise<unknown>>();

  constructor(private readonly dir: string) {}

  private file(key: string): string {
    const full = path.resolve(this.dir, key);
    if (!full.startsWith(path.resolve(this.dir) + path.sep)) throw new Error(`Invalid key: ${key}`);
    return full;
  }

  private serial<T>(key: string, work: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(key) ?? Promise.resolve();
    const run = prev.then(work, work);
    this.queues.set(
      key,
      run.catch(() => undefined),
    );
    return run;
  }

  async get(key: string): Promise<StoredDoc | null> {
    try {
      const data = await fs.readFile(this.file(key), 'utf8');
      return { data, etag: etagOf(data) };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  put(key: string, data: string, options: PutOptions = {}): Promise<{ etag: string }> {
    return this.serial(key, async () => {
      const current = await this.get(key);
      if (options.ifNoneMatch === '*' && current) throw new ConflictError();
      if (options.ifMatch !== undefined && current?.etag !== options.ifMatch)
        throw new ConflictError();
      const target = this.file(key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmp, data, 'utf8');
      await fs.rename(tmp, target);
      return { etag: etagOf(data) };
    });
  }

  append(key: string, line: string): Promise<void> {
    return this.serial(key, async () => {
      const target = this.file(key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.appendFile(target, line.replace(/\n+$/, '') + '\n', 'utf8');
    });
  }

  async list(prefix: string): Promise<string[]> {
    const out: string[] = [];
    const root = path.resolve(this.dir);
    const walk = async (d: string): Promise<void> => {
      let entries;
      try {
        entries = await fs.readdir(d, { withFileTypes: true });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw e;
      }
      for (const entry of entries) {
        const p = path.join(d, entry.name);
        if (entry.isDirectory()) await walk(p);
        else if (!entry.name.endsWith('.tmp'))
          out.push(path.relative(root, p).split(path.sep).join('/'));
      }
    };
    await walk(root);
    return out.filter((k) => k.startsWith(prefix)).sort();
  }

  async move(from: string, to: string): Promise<void> {
    await fs.mkdir(path.dirname(this.file(to)), { recursive: true });
    await fs.rename(this.file(from), this.file(to));
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.file(key), { force: true });
  }
}
