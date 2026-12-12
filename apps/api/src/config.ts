import { readFileSync } from 'node:fs';
import { oidcOptionsSchema } from '@planner/adapters';
import { z } from 'zod';

const adapter = <T extends z.ZodTypeAny>(options: T) =>
  z.object({ adapter: z.string().min(1), options: options.default({} as never) });

export const configSchema = z.object({
  org: z.object({
    name: z.string(),
    shortName: z.string(),
    logoUrl: z.string().nullable(),
    theme: z.object({ accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a #rrggbb colour') }),
  }),
  storage: adapter(z.record(z.string(), z.unknown())),
  host: adapter(z.record(z.string(), z.unknown())),
  auth: adapter(z.record(z.string(), z.unknown())),
  directory: adapter(z.record(z.string(), z.unknown())),
  holidays: z.object({ adapter: z.string() }),
  calendar: z.object({
    workWeek: z.array(z.number().int().min(0).max(6)).min(1),
    timeZone: z.string().min(1),
  }),
  admins: z.object({ aliases: z.array(z.string()), group: z.string().nullable() }),
  access: z.object({ allowedGroups: z.array(z.string()), allowedEmails: z.array(z.string()) }),
  ai: z.object({
    adapter: z.string().nullable(),
    /** The provider's settings, such as the model. */
    options: z.record(z.string(), z.unknown()).default({}),
    maxToolCalls: z.number().int().positive().default(10),
  }),
  restore: z
    .object({ drainSeconds: z.number().int().nonnegative().default(60) })
    .default({ drainSeconds: 60 }),
  deploy: z.object({ target: z.string().nullable(), previewTarget: z.string().nullable() }),
  features: z.object({ mcp: z.boolean(), chatbot: z.boolean() }),
  plugins: z.array(z.string()),
});
export type Config = z.infer<typeof configSchema>;

export class ConfigError extends Error {}

/** Validates a parsed config and names exactly what is wrong. */
export function parseConfig(raw: unknown): Config {
  const result = configSchema.safeParse(raw);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
  );
  throw new ConfigError(`Invalid planner config:\n${problems.join('\n')}`);
}

export function loadConfig(path = process.env.PLANNER_CONFIG ?? './planner.config.json'): Config {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new ConfigError(
      `Cannot read config file ${path}. Copy planner.config.example.json to planner.config.json.`,
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new ConfigError(`Config file ${path} is not valid JSON: ${(e as Error).message}`);
  }
  return parseConfig(raw);
}

/** What the browser needs to sign in. Never includes anything secret. */
export function publicAuth(config: Config): {
  adapter: string;
  authority?: string;
  clientId?: string;
  scope?: string;
} {
  if (config.auth.adapter !== 'oidc') return { adapter: config.auth.adapter };
  const o = oidcOptionsSchema.parse(config.auth.options);
  return { adapter: 'oidc', authority: o.issuer, clientId: o.clientId, scope: o.scope };
}
