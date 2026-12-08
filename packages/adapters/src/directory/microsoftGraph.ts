import { z } from 'zod';
import { graphAppOptions, graphClient, graphSecret, graphToken, type Graph } from '../graph.js';
import type { DirectoryPerson, DirectoryProvider } from './types.js';

export const microsoftGraphOptions = graphAppOptions.extend({
  /** Which Graph property is the person's alias (the part before the @). */
  aliasFrom: z.enum(['userPrincipalName', 'mail']).default('userPrincipalName'),
});
export type MicrosoftGraphOptions = z.infer<typeof microsoftGraphOptions>;

interface GraphUser {
  displayName?: string | null;
  mail?: string | null;
  userPrincipalName?: string | null;
}

const FIELDS = '$select=displayName,mail,userPrincipalName';
const HEADERS = { consistencylevel: 'eventual' };
const clean = (text: string): string =>
  text
    .replace(/["'\\]/g, ' ')
    .trim()
    .slice(0, 100);

/** Looks people up in Microsoft Entra ID. Needs only the `User.ReadBasic.All` application permission. */
export function graphDirectory(
  graph: Graph,
  aliasFrom: MicrosoftGraphOptions['aliasFrom'] = 'userPrincipalName',
): DirectoryProvider {
  const person = (u: GraphUser): DirectoryPerson | null => {
    const email = u.mail ?? u.userPrincipalName;
    const source = u[aliasFrom] ?? email;
    if (!source) return null;
    const alias = (source.split('@')[0] ?? source).toLowerCase();
    return { alias, name: u.displayName ?? alias, email: email ?? '' };
  };

  async function users(query: string): Promise<DirectoryPerson[]> {
    try {
      const res = await graph.request(`/users?${query}&${FIELDS}&$top=25`, { headers: HEADERS });
      if (!res.ok) return [];
      const body = (await res.json()) as { value?: GraphUser[] };
      return (body.value ?? []).flatMap((u) => person(u) ?? []);
    } catch {
      return []; // the directory being down must never break adding a person by hand
    }
  }

  return {
    searchable: true,
    async search(query) {
      const q = clean(query);
      if (!q) return [];
      return users(
        `$search=${encodeURIComponent(`"displayName:${q}" OR "mail:${q}" OR "userPrincipalName:${q}"`)}&$count=true`,
      );
    },
    async get(alias) {
      const a = clean(alias).toLowerCase();
      if (!a) return null;
      const found = await users(
        `$filter=${encodeURIComponent(`startsWith(userPrincipalName,'${a}@')`)}&$count=true`,
      );
      return found.find((p) => p.alias === a) ?? null;
    },
  };
}

export function microsoftGraphDirectory(input: unknown, env = process.env): DirectoryProvider {
  const o = microsoftGraphOptions.parse(input);
  const secret = graphSecret(o, 'the microsoft-graph directory', env);
  return graphDirectory(graphClient(graphToken(o, secret)), o.aliasFrom);
}
