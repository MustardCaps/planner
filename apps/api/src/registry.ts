import {
  devStubAuth,
  FsStorage,
  MemoryStorage,
  noHolidays,
  oidcAuth,
  usFederalHolidays,
  type HolidayProvider,
  type AuthAdapter,
  type Storage,
} from '@planner/adapters';
import { peopleDoc } from '@planner/schema';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import type { Config } from './config.js';
import { keys } from './keys.js';

export class RegistryError extends Error {}

type Options = Record<string, unknown>;
type StorageFactory = (options: Options) => Storage;
type AuthFactory = (options: Options, storage: Storage) => AuthAdapter;
type HolidayFactory = () => HolidayProvider;

/** A company plug-in module (under deploy/<company>/plugins/) default-exports one of these. */
export interface Plugin {
  storage?: Record<string, StorageFactory>;
  auth?: Record<string, AuthFactory>;
  holidays?: Record<string, HolidayFactory>;
}

const storages: Record<string, StorageFactory> = {
  fs: (o) => new FsStorage(String(o.dir ?? './data')),
  memory: () => new MemoryStorage(),
};

const holidayProviders: Record<string, HolidayFactory> = {
  none: noHolidays,
  'us-federal': usFederalHolidays,
};

const auths: Record<string, AuthFactory> = {
  'dev-stub': (_o, storage) =>
    devStubAuth(async (alias) => {
      const doc = await storage.get(keys.people);
      const person = doc
        ? peopleDoc.parse(JSON.parse(doc.data)).people.find((p) => p.alias === alias)
        : undefined;
      return person ? { name: person.name, email: person.email } : null;
    }),
  oidc: (o) => oidcAuth(o as Parameters<typeof oidcAuth>[0]),
};

/** Adds the extension points named in config.plugins (module paths, relative to the working directory). */
export async function loadPlugins(config: Config): Promise<void> {
  for (const file of config.plugins) {
    const mod = (await import(pathToFileURL(path.resolve(file)).href)) as { default?: Plugin };
    if (!mod.default)
      throw new RegistryError(`Plug-in ${file} must default-export its extension points`);
    Object.assign(storages, mod.default.storage);
    Object.assign(auths, mod.default.auth);
    Object.assign(holidayProviders, mod.default.holidays);
  }
}

function pick<T>(kind: string, table: Record<string, T>, name: string): T {
  const found = table[name];
  if (!found)
    throw new RegistryError(
      `Unknown ${kind} adapter "${name}". Available: ${Object.keys(table).join(', ')}`,
    );
  return found;
}

export const resolveStorage = (config: Config): Storage =>
  pick('storage', storages, config.storage.adapter)(config.storage.options as Options);
export const resolveAuth = (config: Config, storage: Storage): AuthAdapter =>
  pick('auth', auths, config.auth.adapter)(config.auth.options as Options, storage);
export const resolveHolidays = (config: Config): HolidayProvider =>
  pick('holidays', holidayProviders, config.holidays.adapter)();
