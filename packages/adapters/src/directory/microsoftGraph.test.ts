import { describe, expect, it } from 'vitest';
import { directoryContract } from '../../contracts/directory.contract.js';
import { FakeGraph } from '../fakes/graph.js';
import { graphClient, graphToken } from '../graph.js';
import { graphDirectory, microsoftGraphDirectory } from './microsoftGraph.js';

const people = [
  {
    displayName: 'Olive Example',
    mail: 'Olive@example.test',
    userPrincipalName: 'olive@example.test',
  },
  { displayName: 'Omar Example', mail: null, userPrincipalName: 'omar@example.test' },
];
const make = (fake = new FakeGraph()) => {
  fake.users = people;
  return {
    fake,
    dir: graphDirectory(
      graphClient(
        graphToken({ tenantId: 't', clientId: 'c', clientSecretEnv: 'S' }, 'secret', fake.fetch),
        fake.fetch,
      ),
    ),
  };
};

directoryContract('microsoft-graph (in-process fake)', () => make().dir, {
  alias: 'olive',
  query: 'oli',
});

describe('microsoft-graph directory', () => {
  it('finds people by name and lower-cases the alias', async () => {
    const found = await make().dir.search('Olive');
    expect(found).toEqual([{ alias: 'olive', name: 'Olive Example', email: 'Olive@example.test' }]);
  });

  it('falls back to the sign-in name when a person has no mail', async () => {
    expect((await make().dir.get('omar'))?.email).toBe('omar@example.test');
  });

  it('strips quotes from what people type, so a search cannot change the query', async () => {
    const { fake, dir } = make();
    await dir.search(`x" OR "mail:`);
    const sent = decodeURIComponent(fake.requests.at(-1)!.url);
    expect(sent).not.toContain('x" OR');
  });

  it('answers with nothing, not an error, when Graph is down or refuses', async () => {
    const down = graphDirectory(
      graphClient(
        async () => 't',
        async () => {
          throw new Error('offline');
        },
      ),
    );
    expect(await down.search('olive')).toEqual([]);
    expect(await down.get('olive')).toBeNull();
    const refused = graphDirectory(
      graphClient(
        async () => 't',
        async () => new Response('no', { status: 403 }),
      ),
    );
    expect(await refused.search('olive')).toEqual([]);
  });

  it('reuses its token until shortly before it expires', async () => {
    const fake = new FakeGraph();
    let now = 0;
    const token = graphToken(
      { tenantId: 't', clientId: 'c', clientSecretEnv: 'S' },
      'secret',
      fake.fetch,
      () => now,
    );
    await token();
    await token();
    expect(fake.tokens).toBe(1);
    now = 3_600_000;
    await token();
    expect(fake.tokens).toBe(2);
  });

  it('fails at startup when the secret variable is missing, naming it', () => {
    expect(() =>
      microsoftGraphDirectory({ tenantId: 't', clientId: 'c', clientSecretEnv: 'NOPE_GRAPH' }, {}),
    ).toThrow('NOPE_GRAPH');
  });
});
