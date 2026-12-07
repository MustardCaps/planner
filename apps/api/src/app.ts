import { systemClock } from './clock.js';
import { loadConfig, type Config } from './config.js';
import { createApi } from './core/handler.js';
import { loadPlugins, resolveAuth, resolveStorage } from './registry.js';

/** Wires config → adapters → API core. Shared by the local server and the scripts. */
export async function buildApp(config: Config = loadConfig()) {
  await loadPlugins(config);
  const storage = resolveStorage(config);
  const clock = systemClock(config.calendar.timeZone);
  const auth = resolveAuth(config, storage);
  return { config, storage, clock, auth, api: createApi({ config, storage, clock, auth }) };
}
