import type { Storage } from '@planner/adapters';
import { createBackup } from './backup.js';
import { restoreBackup } from './restore.js';
import { createShare, importShare } from './share.js';
import { validateBackup } from './validate.js';
import { readZip } from './zip.js';

export interface Deps {
  storage: Storage;
  today: () => string;
  now: () => string;
  /** Rebuilds `computed/` and the project list. */
  rebuildDerived: () => Promise<void>;
  log: (message: string) => void;
}

/** `npm run export`: a full backup, or with `projects` a shareable export of just those. */
export async function runExport(
  deps: Deps,
  options: { projects?: string[] },
): Promise<{ fileName: string; data: Buffer }> {
  if (options.projects) {
    if (options.projects.length === 0) throw new Error('Give at least one --project <id>');
    return {
      fileName: `planner-share-${deps.today()}.zip`,
      data: await createShare(deps.storage, options.projects, deps.now()),
    };
  }
  return {
    fileName: `planner-backup-${deps.today()}.zip`,
    data: await createBackup(deps.storage, deps.now()),
  };
}

export interface ImportOptions {
  file: string;
  data: Buffer;
  share: boolean;
  /** Share imports: who owns the new projects. */
  asAlias?: string;
  force: boolean;
  drainSeconds: number;
  sleep: (ms: number) => Promise<void>;
  who: string;
}

/** `npm run import <file>`: restore a full backup, or add a shareable export's projects. */
export async function runImport(deps: Deps, o: ImportOptions): Promise<void> {
  if (o.share) {
    if (!o.asAlias)
      throw new Error('A shareable import needs --as <alias>: who will own the projects');
    const added = await importShare({
      storage: deps.storage,
      archive: o.data,
      asAlias: o.asAlias,
      now: deps.now,
    });
    await deps.rebuildDerived();
    for (const p of added) deps.log(`Added "${p.name}" as ${p.id}, owned by ${o.asAlias}.`);
    return;
  }
  const archive = validateBackup(readZip(o.data));
  await restoreBackup({
    storage: deps.storage,
    archive,
    archiveName: o.file,
    force: o.force,
    who: o.who,
    drainSeconds: o.drainSeconds,
    now: deps.now,
    sleep: o.sleep,
    rebuildDerived: deps.rebuildDerived,
    log: deps.log,
  });
}
