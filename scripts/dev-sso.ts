import { OAuth2Server } from 'oauth2-mock-server';

/**
 * A mock OIDC identity provider for trying the real sign-in flow on a laptop (npm run dev:sso).
 * It has no login page: it signs you in as SSO_USER (default "avery", the admin in the dev config).
 * Example: SSO_USER=blake npm run dev:sso
 */
const PORT = Number(process.env.SSO_PORT ?? 8090);
const USER = process.env.SSO_USER ?? 'avery';
const AUDIENCE = 'planner-api';

const server = new OAuth2Server();
await server.issuer.keys.generate('RS256');
server.service.on('beforeTokenSigning', (token: { payload: Record<string, unknown> }) => {
  Object.assign(token.payload, {
    aud: AUDIENCE,
    preferred_username: `${USER}@example.test`,
    name: USER,
    email: `${USER}@example.test`,
    groups: [],
  });
});
await server.start(PORT, 'localhost');
console.log(
  `Mock OIDC provider ${server.issuer.url} signs you in as "${USER}" (audience "${AUDIENCE}", client "planner-web")`,
);
