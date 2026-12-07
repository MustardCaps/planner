import type { Storage } from '@planner/adapters';
import { keys } from '../keys.js';
import { inBackup } from './backup.js';
import type { Archive } from './validate.js';

export class RestoreRefused extends Error {}

export interface RestoreOptions {
  storage: Storage;
  archive: Archive;
  archiveName: string;
  /** Replace whatever is there (also how an interrupted restore is resumed). */
  force: boolean;
  who: string;
  /** Seconds to wait, after the marker is written, for saves already in progress to finish. */
  drainSeconds: number;
  now: () => string;
  sleep: (ms: number) => Promise<void>;
  /** Rebuilds `computed/` and the project list from the restored documents. */
  rebuildDerived: () => Promise<void>;
  log?: (message: string) => void;
}

/** True when the store holds any document a backup would hold, or an unfinished restore's marker. */
export async function storeHasData(storage: Storage): Promise<boolean> {
  const stored = await storage.list('');
  return stored.some((k) => inBackup(k) || k === keys.restoreMarker);
}

/**
 * Restores an already validated backup, in the order the spec fixes: marker, drain, move aside what
 * isn't in the archive, write the archive, rebuild, and only then clear the marker. Every step is
 * safe to repeat, so a restore that stopped halfway is finished by running it again with `force`.
 */
export async function restoreBackup(o: RestoreOptions): Promise<void> {
  const log = o.log ?? (() => undefined);
  if ((await storeHasData(o.storage)) && !o.force) {
    const interrupted = await o.storage.get(keys.restoreMarker);
    throw new RestoreRefused(
      interrupted
        ? 'A restore did not finish. Run it again with --force to complete it.'
        : 'The store is not empty. Use --force to replace it (what is there moves to pre-restore/).',
    );
  }

  await o.storage.put(
    keys.restoreMarker,
    JSON.stringify({ by: o.who, at: o.now(), archive: o.archiveName }, null, 2),
  );
  log(`Restore started. Waiting ${o.drainSeconds}s for saves in progress to finish…`);
  if (o.drainSeconds > 0) await o.sleep(o.drainSeconds * 1000);

  const aside = `pre-restore/${o.now().replace(/[:.]/g, '-')}`;
  let moved = 0;
  for (const key of await o.storage.list('')) {
    if (key === keys.restoreMarker || key.startsWith('pre-restore/') || o.archive.docs.has(key))
      continue;
    await o.storage.move(key, `${aside}/${key}`);
    moved += 1;
  }
  if (moved > 0) log(`Moved ${moved} documents that aren't in the backup to ${aside}/.`);

  for (const [key, text] of o.archive.docs) await o.storage.put(key, text);
  log(`Wrote ${o.archive.docs.size} documents.`);

  await o.rebuildDerived();
  await o.storage.delete(keys.restoreMarker);
  log('Restore finished.');
}
