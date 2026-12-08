import type { PutOptions, Storage, StoredDoc } from './types.js';

/**
 * A storage whose real client is built on first use (so an SDK is only loaded when it is used).
 * Options are validated before this is created, so a bad config still fails at startup.
 */
export function lazyStorage(init: () => Promise<Storage>): Storage {
  let ready: Promise<Storage> | undefined;
  const use = (): Promise<Storage> =>
    (ready ??= init().catch((e: unknown) => {
      ready = undefined; // try again next time rather than failing forever
      throw e;
    }));
  return {
    get: async (key: string): Promise<StoredDoc | null> => (await use()).get(key),
    put: async (key: string, data: string, options?: PutOptions) =>
      (await use()).put(key, data, options),
    append: async (key: string, line: string) => (await use()).append(key, line),
    list: async (prefix: string) => (await use()).list(prefix),
    move: async (from: string, to: string) => (await use()).move(from, to),
    delete: async (key: string) => (await use()).delete(key),
  };
}
