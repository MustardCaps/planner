import type { Storage } from '@planner/adapters';
import { keys } from '../keys.js';
import { writeZip, type ZipEntry } from './zip.js';

export const BACKUP_FORMAT = 'planner-backup';
export const MANIFEST = 'planner-backup.json';

/**
 * What a full backup covers. `computed/` and `previews/` are left out on purpose: the first is
 * rebuilt, the second is discarded. `pre-restore/` is an old restore's leftovers, not data.
 */
export const BACKUP_PREFIXES = ['projects/', 'trash/', 'history/', 'team/', 'admin/'] as const;

export const inBackup = (key: string): boolean =>
  key !== keys.restoreMarker && BACKUP_PREFIXES.some((p) => key.startsWith(p));

export interface Manifest {
  format: typeof BACKUP_FORMAT;
  version: 1;
  createdAt: string;
  keys: string[];
}

/** Every document an instance needs to recover, as a zip. Confidential: it holds emails and notes. */
export async function createBackup(storage: Storage, createdAt: string): Promise<Buffer> {
  const stored = (await storage.list('')).filter(inBackup).sort();
  const entries: ZipEntry[] = [];
  for (const key of stored) {
    const doc = await storage.get(key);
    if (doc) entries.push({ name: key, data: Buffer.from(doc.data, 'utf8') });
  }
  const manifest: Manifest = {
    format: BACKUP_FORMAT,
    version: 1,
    createdAt,
    keys: entries.map((e) => e.name),
  };
  return writeZip([
    { name: MANIFEST, data: Buffer.from(JSON.stringify(manifest, null, 2)) },
    ...entries,
  ]);
}
