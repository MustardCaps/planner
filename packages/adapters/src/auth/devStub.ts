import type { AuthAdapter } from './types.js';

export type PersonLookup = (alias: string) => Promise<{ name: string; email: string } | null>;

/** Local only: `Authorization: Bearer dev:<alias>` or `X-Dev-User: <alias>`. */
export function devStubAuth(
  lookup: PersonLookup,
  env: string | undefined = process.env.NODE_ENV,
): AuthAdapter {
  if (env === 'production')
    throw new Error('The dev-stub auth adapter refuses to run when NODE_ENV=production');
  return {
    async getUser(headers) {
      const bearer = headers.authorization?.match(/^Bearer dev:(.+)$/i)?.[1];
      const alias = (bearer ?? headers['x-dev-user'])?.trim();
      if (!alias) return null;
      const person = await lookup(alias);
      return { alias, name: person?.name ?? alias, email: person?.email ?? '', groups: [] };
    },
  };
}
