import { createHash } from 'node:crypto';
import { z } from 'zod';
import { requireEnv } from '../env.js';
import { BlobStorage, type BlobBackend } from './blob.js';
import { ConflictError, type PutOptions, type Storage, type StoredDoc } from './types.js';

export const artifactoryOptions = z.object({
  /** The Artifactory base URL, including the context path, e.g. https://artifacts.example.test/artifactory */
  url: z.url(),
  /** A generic local repository that holds the planner's files. */
  repo: z.string().regex(/^[\w.-]+$/, 'a repository key (letters, digits, . _ -)'),
  /** Folder in the repository for the planner's files. */
  folder: z.string().min(1).default('planner'),
  /** Env var holding an access token (sent as a bearer token), or the password when `usernameEnv` is set. */
  tokenEnv: z.string().min(1),
  /** Env var holding a user name: set it to sign in with user name and password/API key instead. */
  usernameEnv: z.string().optional(),
});

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const sha1 = (data: string) => createHash('sha1').update(data).digest('hex');
const encode = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/**
 * Artifactory cannot refuse a write because the file changed since it was read (no If-Match), so
 * this backend checks the condition and writes while holding a lock for that file. The lock lives
 * in this server process: it protects the planner's data only while ONE server writes to the folder.
 */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(id: string, work: () => Promise<T>): Promise<T> {
  const run = (locks.get(id) ?? Promise.resolve()).then(work, work);
  const tail = run.catch(() => undefined);
  locks.set(id, tail);
  void tail.then(() => {
    if (locks.get(id) === tail) locks.delete(id);
  });
  return run;
}

async function fail(res: Response, what: string): Promise<never> {
  throw new Error(`${what} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
}

/** Documents as files in an Artifactory generic repository; the etag is the file's SHA-1. */
export function artifactoryBackend(
  fetch: Fetch,
  url: string,
  repo: string,
  folder: string,
  authorization: string,
): BlobBackend {
  const base = url.replace(/\/+$/, '');
  const root = folder.replace(/^\/+|\/+$/g, '');
  const file = (key: string) => `${base}/${repo}/${encode(`${root}/${key}`)}`;
  const auth = { authorization };

  async function read(key: string): Promise<StoredDoc | null> {
    const res = await fetch(file(key), { headers: auth });
    if (res.status === 404) return null;
    if (!res.ok) await fail(res, 'Reading an Artifactory file');
    const data = await res.text();
    return { data, etag: sha1(data) };
  }

  return {
    read,
    write: (key, data, c: PutOptions) =>
      withLock(`${base}/${repo}/${root}/${key}`, async () => {
        if (c.ifMatch !== undefined || c.ifNoneMatch) {
          const current = await read(key);
          if (c.ifNoneMatch && current) throw new ConflictError();
          if (c.ifMatch !== undefined && current?.etag !== c.ifMatch) throw new ConflictError();
        }
        const etag = sha1(data);
        const res = await fetch(file(key), {
          method: 'PUT',
          headers: { ...auth, 'content-type': 'application/json', 'x-checksum-sha1': etag },
          body: data,
        });
        if (!res.ok) await fail(res, 'Writing an Artifactory file');
        return { etag };
      }),
    async list(prefix) {
      const res = await fetch(
        `${base}/api/storage/${repo}/${encode(root)}?list&deep=1&listFolders=0`,
        { headers: auth },
      );
      if (res.status === 404) return [];
      if (!res.ok) await fail(res, 'Listing Artifactory files');
      const body = (await res.json()) as { files?: { uri: string; folder?: boolean }[] };
      return (body.files ?? [])
        .filter((f) => !f.folder)
        .map((f) => decodeURIComponent(f.uri).replace(/^\/+/, ''))
        .filter((k) => k.startsWith(prefix))
        .sort();
    },
    async remove(key) {
      const res = await fetch(file(key), { method: 'DELETE', headers: auth });
      if (!res.ok && res.status !== 404) await fail(res, 'Deleting an Artifactory file');
    },
  };
}

/** `artifactory`: for companies whose approved store is an Artifactory generic repository. */
export function artifactoryStorage(input: unknown, env = process.env, fetchFn: Fetch = fetch) {
  const o = artifactoryOptions.parse(input);
  const usedFor = 'the artifactory storage adapter';
  const token = requireEnv(o.tokenEnv, usedFor, env);
  const authorization = o.usernameEnv
    ? `Basic ${Buffer.from(`${requireEnv(o.usernameEnv, usedFor, env)}:${token}`).toString('base64')}`
    : `Bearer ${token}`;
  const storage: Storage = new BlobStorage(
    artifactoryBackend(fetchFn, o.url, o.repo, o.folder, authorization),
  );
  return storage;
}
