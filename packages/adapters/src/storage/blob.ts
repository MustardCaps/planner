import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

/**
 * What an object store has to offer: read with an etag, write with a precondition, list, remove.
 * `write` must throw ConflictError when `ifMatch` / `ifNoneMatch` fails (including `ifMatch` on a
 * missing key). Azure Blob, S3 and SharePoint each implement this; BlobStorage does the rest.
 */
export interface BlobBackend {
  read(key: string): Promise<StoredDoc | null>;
  write(key: string, data: string, conditions: PutOptions): Promise<{ etag: string }>;
  list(prefix: string): Promise<string[]>;
  remove(key: string): Promise<void>;
}

const MAX_APPEND_TRIES = 50;

/**
 * The Storage interface on top of a BlobBackend. Object stores can't append, so an append reads the
 * file and writes it back with `ifMatch`, trying again if someone else appended first. Every
 * append therefore adds exactly one whole line, and none is lost.
 */
export class BlobStorage implements Storage {
  constructor(private readonly backend: BlobBackend) {}

  get(key: string): Promise<StoredDoc | null> {
    return this.backend.read(key);
  }

  put(key: string, data: string, options: PutOptions = {}): Promise<{ etag: string }> {
    return this.backend.write(key, data, options);
  }

  async append(key: string, line: string): Promise<void> {
    const text = line.replace(/\n+$/, '') + '\n';
    for (let attempt = 0; attempt < MAX_APPEND_TRIES; attempt += 1) {
      const current = await this.backend.read(key);
      try {
        if (current) await this.backend.write(key, current.data + text, { ifMatch: current.etag });
        else await this.backend.write(key, text, { ifNoneMatch: '*' });
        return;
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e;
      }
    }
    throw new Error(`Could not append to ${key}: too many writers at once`);
  }

  list(prefix: string): Promise<string[]> {
    return this.backend.list(prefix);
  }

  async move(from: string, to: string): Promise<void> {
    const doc = await this.backend.read(from);
    if (!doc) throw new Error(`No such key: ${from}`);
    if (from === to) return;
    await this.backend.write(to, doc.data, {});
    await this.backend.remove(from);
  }

  delete(key: string): Promise<void> {
    return this.backend.remove(key);
  }
}
