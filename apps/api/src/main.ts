import { existsSync } from 'node:fs';
import path from 'node:path';
import { buildApp } from './app.js';
import { ConfigError } from './config.js';
import { startLocalServer } from './host/local.js';

try {
  const { config, api } = await buildApp();
  const port = Number(process.env.PORT ?? (config.host.options as { port?: number }).port ?? 8787);
  const webDist = path.resolve(process.env.PLANNER_STATIC_DIR ?? 'apps/web/dist');
  await startLocalServer({
    api,
    port,
    staticDir:
      process.env.PLANNER_SERVE_STATIC !== 'false' && existsSync(webDist) ? webDist : undefined,
  });
  console.log(`Planner API listening on http://localhost:${port}`);
} catch (e) {
  if (e instanceof ConfigError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
