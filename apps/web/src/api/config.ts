import { z } from 'zod';
import { http } from './client';

const publicConfig = z.object({
  org: z.object({
    name: z.string(),
    shortName: z.string(),
    logoUrl: z.string().nullable(),
    theme: z.object({ accent: z.string() }),
  }),
  features: z.object({ mcp: z.boolean(), chatbot: z.boolean() }),
  auth: z.object({
    adapter: z.string(),
    authority: z.string().optional(),
    clientId: z.string().optional(),
    scope: z.string().optional(),
  }),
  directory: z.object({ searchable: z.boolean() }),
  workWeek: z.array(z.number()).min(1),
  devUsers: z.array(z.object({ alias: z.string(), name: z.string() })),
  today: z.string(),
});
export type PublicConfig = z.infer<typeof publicConfig>;

export async function getPublicConfig(): Promise<PublicConfig> {
  return publicConfig.parse((await http.get('/config/public')).data);
}
