export class ConflictError extends Error {
  constructor(message = 'Conflict: the document changed or already exists') {
    super(message);
    this.name = 'ConflictError';
  }
}

export interface StoredDoc {
  data: string;
  etag: string;
}

export interface PutOptions {
  /** Write only if the stored etag equals this. */
  ifMatch?: string;
  /** '*' = write only if the key does not exist. */
  ifNoneMatch?: '*';
}

/**
 * Atomic compare-and-swap per key. A put either fully replaces the document or leaves it
 * unchanged. An append adds one whole line. No guarantee spans two keys.
 */
export interface Storage {
  get(key: string): Promise<StoredDoc | null>;
  put(key: string, data: string, options?: PutOptions): Promise<{ etag: string }>;
  append(key: string, line: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
  move(from: string, to: string): Promise<void>;
  delete(key: string): Promise<void>;
}
