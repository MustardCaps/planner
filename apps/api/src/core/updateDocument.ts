import { ConflictError, type Storage } from '@planner/adapters';
import { HttpError } from '../errors.js';

const RETRIES = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Read-modify-write for a shared document (the team calendar, the people list). The write is
 * conditional on the version just read; if someone else wrote first, we re-read and re-apply our
 * change (up to 5 times, with jitter), so two simultaneous edits both land and neither is lost.
 * `change` returns the new document and anything the caller wants back. It may throw an HttpError.
 */
export async function updateDocument<T, R>(
  storage: Storage,
  key: string,
  parse: (data: unknown) => T,
  empty: () => T,
  change: (doc: T) => { doc: T; result: R },
): Promise<R> {
  for (let attempt = 0; attempt < RETRIES; attempt += 1) {
    const current = await storage.get(key);
    const { doc, result } = change(current ? parse(JSON.parse(current.data)) : empty());
    try {
      await storage.put(
        key,
        JSON.stringify(doc, null, 2),
        current ? { ifMatch: current.etag } : { ifNoneMatch: '*' },
      );
      return result;
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      await sleep(Math.random() * 20);
    }
  }
  throw new HttpError(503, 'That is busy right now; try again');
}
