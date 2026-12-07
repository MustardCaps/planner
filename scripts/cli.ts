import { buildApp } from '../apps/api/src/app.js';
import { loadConfig } from '../apps/api/src/config.js';
import type { Deps } from '../apps/api/src/portability/commands.js';

/** The app wired from `planner.config.json`, as the portability commands need it. */
export async function portabilityDeps(configPath?: string): Promise<{
  deps: Deps;
  drainSeconds: number;
}> {
  const { storage, clock, api, config } = await buildApp(loadConfig(configPath));
  return {
    drainSeconds: config.restore.drainSeconds,
    deps: {
      storage,
      today: () => clock.today(),
      now: () => clock.now(),
      log: (m) => console.log(m),
      rebuildDerived: async () => {
        await api.projects.recalculate('all');
        await api.projects.rebuildIndex();
      },
    },
  };
}

/** `--name value` pairs, repeatable `--project`, and bare flags. Anything else is a positional. */
export function parseArgs(argv: string[]) {
  const flags = new Set<string>();
  const values: Record<string, string[]> = {};
  const positional: string[] = [];
  const withValue = new Set(['project', 'as', 'out', 'drain-seconds', 'config']);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!;
    if (!a.startsWith('--')) positional.push(a);
    else if (withValue.has(a.slice(2))) (values[a.slice(2)] ??= []).push(argv[++i] ?? '');
    else flags.add(a.slice(2));
  }
  return { flags, values, positional };
}
