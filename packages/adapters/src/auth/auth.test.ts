import { OAuth2Server } from 'oauth2-mock-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authContract, type AuthHarness } from '../../contracts/auth.contract.js';
import { devStubAuth } from './devStub.js';
import { oidcAuth } from './oidc.js';

const AUDIENCE = 'planner-api';

authContract('dev-stub', async (): Promise<AuthHarness> => ({
  adapter: devStubAuth(async () => null, 'test'),
  valid: async () => ({ headers: { authorization: 'Bearer dev:olive' }, alias: 'olive' }),
  invalid: async (): Promise<Record<string, string>[]> => [
    {},
    { authorization: 'Bearer nope' },
    { authorization: 'Bearer dev:' },
  ],
}));

describe('dev-stub', () => {
  it('refuses to run in production', () => {
    expect(() => devStubAuth(async () => null, 'production')).toThrow('NODE_ENV=production');
  });
});

// ---- OIDC against a real mock identity provider ----
let server: OAuth2Server;
let other: OAuth2Server;
const token = (s: OAuth2Server, claims: Record<string, unknown>, expiresIn = 3600) =>
  s.issuer.buildToken({
    expiresIn,
    scopesOrTransform: (_header, payload) => void Object.assign(payload, { aud: AUDIENCE }, claims),
  });
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const claims = {
  preferred_username: 'Olive@example.test',
  name: 'Olive Example',
  email: 'olive@example.test',
  groups: ['eng', 'admins'],
};

beforeAll(async () => {
  server = new OAuth2Server();
  other = new OAuth2Server();
  for (const s of [server, other]) await s.issuer.keys.generate('RS256');
  await server.start(0, 'localhost');
  await other.start(0, 'localhost');
});
afterAll(async () => {
  await server.stop();
  await other.stop();
});

const adapter = () =>
  oidcAuth({ issuer: server.issuer.url!, audience: AUDIENCE, clientId: 'planner-web' });

authContract('oidc', async (): Promise<AuthHarness> => {
  const good = await token(server, claims);
  return {
    adapter: adapter(),
    valid: async () => ({ headers: bearer(good), alias: 'olive' }),
    invalid: async () => [
      bearer(await token(server, claims, -120)), // expired
      bearer(await token(server, { ...claims, aud: 'someone-else' })), // wrong audience
      bearer(await token(other, claims)), // signed by a different provider
      bearer(good.slice(0, -4) + 'AAAA'), // tampered signature
      bearer(await token(server, { preferred_username: undefined, email: undefined })), // no identity
    ],
  };
});

describe('oidc claims', () => {
  it('reads alias, name, email and groups from the token', async () => {
    expect(await adapter().getUser(bearer(await token(server, claims)))).toEqual({
      alias: 'olive',
      name: 'Olive Example',
      email: 'olive@example.test',
      groups: ['eng', 'admins'],
    });
  });

  it('falls back to the email claim for the alias', async () => {
    const user = await adapter().getUser(
      bearer(await token(server, { preferred_username: undefined, email: 'sam@example.test' })),
    );
    expect(user?.alias).toBe('sam');
  });

  it('honours configured claim names', async () => {
    const custom = oidcAuth({
      issuer: server.issuer.url!,
      audience: AUDIENCE,
      clientId: 'x',
      aliasClaim: 'upn',
      groupsClaim: 'roles',
    });
    const user = await custom.getUser(
      bearer(await token(server, { upn: 'kim@example.test', roles: ['lead'] })),
    );
    expect(user).toMatchObject({ alias: 'kim', groups: ['lead'] });
  });

  it('ignores dev tokens', async () => {
    expect(await adapter().getUser({ authorization: 'Bearer dev:olive' })).toBeNull();
  });
});
