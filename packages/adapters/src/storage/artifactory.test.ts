import { describe, expect, it } from 'vitest';
import { storageContract } from '../../contracts/storage.contract.js';
import { FakeArtifactory } from '../fakes/artifactory.js';
import { artifactoryOptions, artifactoryStorage } from './artifactory.js';
import { ConflictError } from './types.js';

const URL_ = 'https://artifacts.example.test/artifactory';
const env = { ART_TOKEN: 'test-token' };
const make = (fake = new FakeArtifactory(), folder = 'planner') =>
  artifactoryStorage(
    { url: URL_, repo: 'team-files', folder, tokenEnv: 'ART_TOKEN' },
    env,
    fake.fetch,
  );

// The fake, like Artifactory, has no conditional writes, so this proves the adapter's own lock.
let n = 0;
storageContract('artifactory (in-process fake)', () => make(new FakeArtifactory(), `t${(n += 1)}`));

describe('artifactory', () => {
  it('keeps files under its repository and folder, and lists them without it', async () => {
    const fake = new FakeArtifactory();
    const s = make(fake);
    await s.put('projects/a b.json', '{}');
    expect([...fake.files.keys()]).toEqual(['team-files/planner/projects/a b.json']);
    expect(await s.list('projects/')).toEqual(['projects/a b.json']);
    expect(await s.list('nothing/')).toEqual([]);
  });

  it('sends the token and the file checksum', async () => {
    const fake = new FakeArtifactory();
    const { etag } = await make(fake).put('k', 'v');
    const put = fake.requests.find((r) => r.method === 'PUT')!;
    expect(put.headers.get('authorization')).toBe('Bearer test-token');
    expect(put.headers.get('x-checksum-sha1')).toBe(etag);
  });

  it('refuses a save when someone changed the file outside the planner since it was read', async () => {
    const fake = new FakeArtifactory();
    const s = make(fake);
    const { etag } = await s.put('k', 'one');
    fake.files.set('team-files/planner/k', 'changed by hand');
    await expect(s.put('k', 'two', { ifMatch: etag })).rejects.toBeInstanceOf(ConflictError);
  });

  it('signs in with a user name and password when usernameEnv is set', async () => {
    const seen: string[] = [];
    const s = artifactoryStorage(
      { url: URL_, repo: 'r', tokenEnv: 'P', usernameEnv: 'U' },
      { U: 'svc', P: 'pw' },
      async (_u, init) => {
        seen.push(new Headers(init?.headers).get('authorization') ?? '');
        return new Response('', { status: 404 });
      },
    );
    await s.get('k');
    expect(seen).toEqual([`Basic ${Buffer.from('svc:pw').toString('base64')}`]);
  });

  it('fails at startup when the token variable is missing, naming it', () => {
    expect(() => artifactoryStorage({ url: URL_, repo: 'r', tokenEnv: 'NOPE_ART' }, {})).toThrow(
      'NOPE_ART',
    );
  });

  it('only accepts a plain repository key', () => {
    expect(() => artifactoryOptions.parse({ url: URL_, repo: '../x', tokenEnv: 'T' })).toThrow();
  });
});
