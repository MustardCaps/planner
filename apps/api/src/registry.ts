import {
  anthropicAi,
  artifactoryStorage,
  copilotAi,
  openaiAi,
  azureBlobStorage,
  devStubAuth,
  FsStorage,
  manualDirectory,
  MemoryStorage,
  microsoftGraphDirectory,
  noHolidays,
  oidcAuth,
  s3Storage,
  sharepointStorage,
  usFederalHolidays,
  type DirectoryProvider,
  type HolidayProvider,
  type AiAdapter,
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
type DirectoryFactory = (options: Options) => DirectoryProvider;
type AiFactory = (options: Options) => AiAdapter;

/** A company plug-in module (under deploy/<company>/plugins/) default-exports one of these. */
export interface Plugin {
  ai?: Record<string, AiFactory>;
  storage?: Record<string, StorageFactory>;
  auth?: Record<string, AuthFactory>;
  holidays?: Record<string, HolidayFactory>;
  directory?: Record<string, DirectoryFactory>;
}

const ais: Record<string, AiFactory> = {
  anthropic: anthropicAi,
  openai: openaiAi,
  copilot: copilotAi,
};

const storages: Record<string, StorageFactory> = {
  fs: (o) => new FsStorage(String(o.dir ?? './data')),
  memory: () => new MemoryStorage(),
  'azure-blob': azureBlobStorage,
  s3: s3Storage,
  sharepoint: sharepointStorage,
  artifactory: artifactoryStorage,
};

const holidayProviders: Record<string, HolidayFactory> = {
  none: noHolidays,
  'us-federal': usFederalHolidays,
};

const directories: Record<string, DirectoryFactory> = {
  manual: manualDirectory,
  'microsoft-graph': microsoftGraphDirectory,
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
    Object.assign(ais, mod.default.ai);
    Object.assign(storages, mod.default.storage);
    Object.assign(auths, mod.default.auth);
    Object.assign(holidayProviders, mod.default.holidays);
    Object.assign(directories, mod.default.directory);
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
export const resolveDirectory = (config: Config): DirectoryProvider =>
  pick('directory', directories, config.directory.adapter)(config.directory.options as Options);
/** Null when the chatbot is off. Switching it on without a provider is a start-up error. */
export function resolveAi(config: Config): AiAdapter | null {
  if (!config.features.chatbot) return null;
  if (!config.ai.adapter)
    throw new RegistryError('features.chatbot is on, so ai.adapter must be set (e.g. "anthropic")');
  return pick('ai', ais, config.ai.adapter)(config.ai.options);
}
