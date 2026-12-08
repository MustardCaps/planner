import { describe, expect, it } from 'vitest';
import { storageContract } from '../../contracts/storage.contract.js';
import { FakeGraph } from '../fakes/graph.js';
import { FakePool } from '../fakes/pool.js';
import { FakeAzureContainer, FakeS3 } from '../fakes/objectStores.js';
import { graphClient } from '../graph.js';
import { azureBlobBackend, azureBlobOptions, azureBlobStorage } from './azureBlob.js';
import { BlobStorage, type BlobBackend } from './blob.js';
import { PostgresStorage, postgresOptions, postgresStorage } from './postgres.js';
import { s3Backend, s3Storage } from './s3.js';
import { sharepointBackend, sharepointOptions, sharepointStorage } from './sharepoint.js';
import { ConflictError } from './types.js';
import * as s3sdk from '@aws-sdk/client-s3';

// Every adapter runs the same contract against an in-process stand-in for its service, so these
// run on every `npm test`. The emulator suites at the bottom run only when an emulator is set up.
storageContract(
  'azure-blob (in-process fake)',
  () => new BlobStorage(azureBlobBackend(new FakeAzureContainer())),
);
storageContract(
  's3 (in-process fake)',
  () => new BlobStorage(s3Backend(new FakeS3(), s3sdk, 'bucket', 'planner/')),
);
storageContract(
  'postgres (in-process fake)',
  () =>
    new PostgresStorage(new FakePool(), {
      table: 'planner_docs',
      updatedBy: 'test',
      createTable: true,
    }),
);
const sharepoint = () => {
  const graph = new FakeGraph();
  const client = graphClient(
    async () => 'token-1',
    graph.fetch,
    async () => undefined,
  );
  return { graph, storage: new BlobStorage(sharepointBackend(client, 'drive1', 'planner')) };
};
storageContract('sharepoint (in-process fake Graph)', () => sharepoint().storage);

describe('azure-blob', () => {
  it('returns etags without the quotes Azure adds, and sends them back quoted', async () => {
    const container = new FakeAzureContainer();
    const s = new BlobStorage(azureBlobBackend(container));
    const { etag } = await s.put('k', 'one');
    expect(etag).not.toContain('"');
    await s.put('k', 'two', { ifMatch: etag });
  });

  it('needs exactly one way to sign in', () => {
    expect(() => azureBlobOptions.parse({ container: 'c' })).toThrow('exactly one');
    expect(() =>
      azureBlobOptions.parse({
        container: 'c',
        connectionStringEnv: 'A',
        accountUrl: 'https://x.test',
      }),
    ).toThrow('exactly one');
  });

  it('fails at startup when the connection-string variable is missing, naming it', () => {
    expect(() => azureBlobStorage({ container: 'c', connectionStringEnv: 'NOPE_AZ' }, {})).toThrow(
      'NOPE_AZ',
    );
  });
});

describe('s3', () => {
  it('keeps documents under its prefix and lists them without it', async () => {
    const fake = new FakeS3();
    const s = new BlobStorage(s3Backend(fake, s3sdk, 'b', 'team-a/'));
    await s.put('projects/1.json', 'x');
    expect([...fake.objects.keys()]).toEqual(['team-a/projects/1.json']);
    expect(await s.list('projects/')).toEqual(['projects/1.json']);
  });

  it('lists more than one page', async () => {
    const s = new BlobStorage(s3Backend(new FakeS3(), s3sdk, 'b'));
    for (let i = 0; i < 8; i += 1) await s.put(`p/${i}`, 'x');
    expect(await s.list('p/')).toHaveLength(8);
  });

  it('fails at startup when a credential variable is missing, naming it', () => {
    expect(() =>
      s3Storage({ bucket: 'b', accessKeyIdEnv: 'NOPE_ID', secretAccessKeyEnv: 'NOPE_KEY' }, {}),
    ).toThrow('NOPE_ID');
  });
});

describe('sharepoint', () => {
  it('sends the eTag as If-Match and refuses to overwrite with fail-if-exists', async () => {
    const { graph, storage } = sharepoint();
    const { etag } = await storage.put('a/b.json', '1');
    await storage.put('a/b.json', '2', { ifMatch: etag });
    const put = graph.requests.filter((r) => r.method === 'PUT').at(-1)!;
    expect(put.headers.get('if-match')).toBe(`"${etag}"`);
    expect(put.url).toContain('conflictBehavior=replace');
    await expect(storage.put('a/b.json', '3', { ifNoneMatch: '*' })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('lists across folders and pages', async () => {
    const { storage } = sharepoint();
    for (const k of [
      'history/p1/2026-12.jsonl',
      'history/p1/2026-11.jsonl',
      'history/p2/2026-12.jsonl',
      'projects/p1.json',
      'team/people.json',
    ])
      await storage.put(k, 'x');
    expect(await storage.list('history/')).toEqual([
      'history/p1/2026-11.jsonl',
      'history/p1/2026-12.jsonl',
      'history/p2/2026-12.jsonl',
    ]);
    expect(await storage.list('')).toHaveLength(5);
    expect(await storage.list('nothing/')).toEqual([]);
  });

  it('waits and retries when Graph throttles', async () => {
    const graph = new FakeGraph();
    const slept: number[] = [];
    const client = graphClient(
      async () => 'token-1',
      graph.fetch,
      async (ms) => void slept.push(ms),
    );
    const backend: BlobBackend = sharepointBackend(client, 'drive1', 'planner');
    graph.throttle = 2;
    await backend.write('k', 'v', {});
    expect(slept).toHaveLength(2);
  });

  it('refuses a document over 4 MB', async () => {
    const { storage } = sharepoint();
    await expect(storage.put('big', 'x'.repeat(4 * 1024 * 1024 + 1))).rejects.toThrow('4 MB');
  });

  it('needs a site, an app registration and its secret variable', () => {
    expect(() =>
      sharepointOptions.parse({ tenantId: 't', clientId: 'c', clientSecretEnv: 'S' }),
    ).toThrow();
    expect(() =>
      sharepointStorage(
        { siteId: 's', tenantId: 't', clientId: 'c', clientSecretEnv: 'NOPE_SP' },
        {},
      ),
    ).toThrow('NOPE_SP');
  });
});

describe('postgres', () => {
  it('uses one statement for an append and for a move, so each is atomic', async () => {
    const pool = new FakePool();
    const s = new PostgresStorage(pool, {
      table: 'planner_docs',
      updatedBy: 'test',
      createTable: true,
    });
    await s.append('log', 'a');
    await s.put('x', '1');
    await s.move('x', 'y');
    expect(pool.queries.filter((q) => q.includes('||'))).toHaveLength(1);
    expect(pool.queries.filter((q) => q.startsWith('WITH moved'))).toHaveLength(1);
    await expect(s.move('missing', 'z')).rejects.toThrow('No such key');
  });

  it('records who wrote and does not create the table when told not to', async () => {
    const pool = new FakePool();
    const s = new PostgresStorage(pool, {
      table: 'planner_docs',
      updatedBy: 'planner-test',
      createTable: false,
    });
    await s.put('k', 'v');
    expect(pool.rows.get('k')?.updated_by).toBe('planner-test');
    expect(pool.queries.some((q) => q.startsWith('CREATE TABLE'))).toBe(false);
  });

  it('only accepts a plain table name, so config can never inject SQL', () => {
    expect(() =>
      postgresOptions.parse({ connectionStringEnv: 'X', table: 'docs; drop table x' }),
    ).toThrow();
  });

  it('fails at startup when the connection variable is missing, naming it', () => {
    expect(() => postgresStorage({ connectionStringEnv: 'NOPE_PG' }, {})).toThrow('NOPE_PG');
  });
});
