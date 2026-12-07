import { randomUUID } from 'node:crypto';
import { applyActuals, CycleError } from '@planner/scheduler';
import { ConflictError, type Storage } from '@planner/adapters';
import {
  applyPlanFields,
  canChangeSharing,
  canDelete,
  canEditPlan,
  canView,
  forbiddenPlanBodyField,
  type Actor,
} from '@planner/permissions';
import {
  PLAN_FIELDS,
  SCHEMA_VERSION,
  baselineInput,
  createProjectInput,
  project as projectSchema,
  sharingInput,
  type Change,
  type ComputedDoc,
  type HistoryLine,
  type Project,
  type ProjectCard,
} from '@planner/schema';
import type { Clock } from '../clock.js';
import { diff } from '../diff.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import type { Scope } from './calendar.js';
import { ComputedStore, type ComputedOptions } from './computedStore.js';
import { snapshotOf, withActiveBaseline, withNewBaseline, withoutBaseline } from './baselines.js';
import { HistoryStore } from './historyStore.js';
import { IndexStore } from './indexStore.js';

export interface Saved {
  project: Project;
  etag: string;
  /** Things that didn't block the save but will be repaired on the next read. */
  warnings: string[];
}
export interface Loaded {
  project: Project;
  etag: string;
  computed: ComputedDoc;
}

type Via = Project['lastChange']['via'];
const uniq = (xs: string[]) => [...new Set(xs)];
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!)
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'PRJ';

async function ignoreFailure(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch {
    /* derived data: repaired on the next read */
  }
}

/**
 * Project saves, per the spec: the project file is the commit point. Calculated dates, History and
 * the project list are derived from it, written after it, and repaired on read if a write is lost.
 */
export class ProjectService {
  private readonly history: HistoryStore;
  private readonly index: IndexStore;
  private readonly computed: ComputedStore;

  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
    options: ComputedOptions,
  ) {
    this.history = new HistoryStore(storage);
    this.computed = new ComputedStore(storage, clock, options);
    this.index = new IndexStore(
      storage,
      clock,
      async (p) => (await this.computed.forProject(p)).project,
    );
  }

  // ---------- reads ----------

  /** The index supplies candidates and card details; the project file decides who sees a card. */
  async list(actor: Actor): Promise<ProjectCard[]> {
    const candidates = (await this.index.entries()).filter((e) => canView(actor, e));
    const ctx = await this.computed.context();
    const cards = await Promise.all(
      candidates.map(async (e): Promise<ProjectCard | null> => {
        const loaded = await this.load(e.id).catch(() => null);
        if (!loaded || loaded.project.deletedAt || !canView(actor, loaded.project)) return null;
        const p = loaded.project;
        const membership =
          p.ownerAlias === actor.alias
            ? 'owner'
            : p.editors.includes(actor.alias)
              ? 'editor'
              : p.viewers.includes(actor.alias)
                ? 'viewer'
                : null;
        const c = (await this.computed.forProject(p, ctx)).project;
        return {
          id: p.id,
          name: p.name,
          ownerAlias: p.ownerAlias,
          isPrivate: p.isPrivate,
          membership,
          percentComplete: c.percentComplete,
          health: c.health,
          healthReason: c.healthReason,
          launchForecast: c.launchForecast,
          varianceWd: c.varianceWd,
        };
      }),
    );
    return cards
      .filter((c): c is ProjectCard => c !== null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async get(actor: Actor, id: string): Promise<Loaded> {
    const { project, etag } = await this.loadVisible(actor, id);
    await ignoreFailure(() => this.history.repair(project));
    await ignoreFailure(() => this.index.repairEntry(project));
    return { project, etag, computed: await this.computed.forProject(project) };
  }

  async historyOf(actor: Actor, id: string): Promise<HistoryLine[]> {
    await this.loadVisible(actor, id);
    return this.history.read(id);
  }

  // ---------- writes ----------

  async create(actor: Actor, raw: unknown): Promise<Saved> {
    const input = createProjectInput.parse(raw);
    const editors = uniq(input.editors).filter((a) => a !== actor.alias);
    const viewers = uniq(input.viewers).filter((a) => a !== actor.alias && !editors.includes(a));
    const project = projectSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      id: randomUUID(),
      revision: 1,
      name: input.name,
      description: input.description,
      idPrefix: initials(input.name),
      startDate: input.startDate,
      targetLaunch: null,
      launchMilestoneId: null,
      ownerAlias: actor.alias,
      isPrivate: input.isPrivate,
      editors,
      viewers,
      deletedAt: null,
      lastChange: {
        revision: 1,
        by: actor.alias,
        at: this.clock.now(),
        via: 'ui',
        changes: [{ path: '', old: null, new: 'created' }],
      },
      members: [{ alias: actor.alias, capacity: 1 }],
      workstreams: [],
      tasks: [],
      milestones: [],
      baselines: [],
      raid: [],
      weeklyStatus: [],
    });
    await this.assertNotRestoring();
    const { etag } = await this.storage.put(
      keys.project(project.id),
      JSON.stringify(project, null, 2),
      { ifNoneMatch: '*' },
    );
    return { project, etag, warnings: await this.afterCommit(project) };
  }

  /** PUT /projects/:id: plan fields only. Sharing and server-owned fields can't be changed here. */
  async savePlan(
    actor: Actor,
    id: string,
    body: unknown,
    ifMatch: string | undefined,
    via: Via = 'ui',
  ): Promise<Saved> {
    const { project, etag } = await this.loadForWrite(actor, id, ifMatch, canEditPlan);
    if (typeof body !== 'object' || body === null || Array.isArray(body))
      throw new HttpError(400, 'Expected a project document');
    const input = body as Record<string, unknown>;
    const forbidden = forbiddenPlanBodyField(project as unknown as Record<string, unknown>, input);
    if (forbidden)
      throw new HttpError(
        403,
        `Only the owner or an admin can change "${forbidden}"; use the sharing route`,
      );
    if (
      'baselines' in input &&
      JSON.stringify(input.baselines) !== JSON.stringify(project.baselines)
    ) {
      throw new HttpError(403, 'Baselines can only be changed through the baseline routes');
    }
    const applied = applyPlanFields(project, input);
    const merged =
      via === 'import'
        ? applied
        : { ...applied, tasks: applyActuals(project.tasks, applied.tasks, this.clock.today()) };
    await this.assertSchedulable(merged);
    const pick = (p: Record<string, unknown>) =>
      Object.fromEntries(PLAN_FIELDS.map((f) => [f, p[f]]));
    return this.commit(
      actor,
      project,
      etag,
      merged,
      diff(pick(project as never), pick(merged as never)),
      via,
    );
  }

  /**
   * The baseline routes: owner, editors and admins. Setting one records dates from a fresh
   * scheduler run, never from the cache. `who` and `when` come from the server.
   */
  async setBaseline(actor: Actor, id: string, raw: unknown, ifMatch: string | undefined) {
    const { label } = baselineInput.parse(raw);
    return this.changeBaselines(actor, id, ifMatch, async (p) =>
      withNewBaseline(p, {
        id: randomUUID(),
        label,
        setBy: actor.alias,
        setAt: this.clock.now(),
        ...snapshotOf(await this.computed.calculate(p, await this.computed.context())),
      }),
    );
  }

  activateBaseline(actor: Actor, id: string, bid: string, ifMatch: string | undefined) {
    return this.changeBaselines(actor, id, ifMatch, (p) => withActiveBaseline(p, bid));
  }

  deleteBaseline(actor: Actor, id: string, bid: string, ifMatch: string | undefined) {
    return this.changeBaselines(actor, id, ifMatch, (p) => withoutBaseline(p, bid));
  }

  private async changeBaselines(
    actor: Actor,
    id: string,
    ifMatch: string | undefined,
    change: (p: Project) => Project['baselines'] | Promise<Project['baselines']>,
  ): Promise<Saved> {
    const { project, etag } = await this.loadForWrite(actor, id, ifMatch, canEditPlan);
    const baselines = await change(project);
    const changes = diff({ baselines: project.baselines }, { baselines });
    return this.commit(actor, project, etag, { ...project, baselines }, changes, 'ui');
  }

  /** PUT /projects/:id/sharing: owner and admins only. */
  async saveSharing(
    actor: Actor,
    id: string,
    raw: unknown,
    ifMatch: string | undefined,
  ): Promise<Saved> {
    const { project, etag } = await this.loadForWrite(actor, id, ifMatch, canChangeSharing);
    const input = sharingInput.parse(raw);
    const ownerAlias = input.ownerAlias ?? project.ownerAlias;
    const previousOwner = ownerAlias !== project.ownerAlias ? [project.ownerAlias] : [];
    const editors = uniq([...input.editors, ...previousOwner]).filter((a) => a !== ownerAlias);
    const viewers = uniq(input.viewers).filter((a) => a !== ownerAlias && !editors.includes(a));
    const next = { ...project, isPrivate: input.isPrivate, editors, viewers, ownerAlias };
    const share = (p: Project) => ({
      isPrivate: p.isPrivate,
      editors: p.editors,
      viewers: p.viewers,
      ownerAlias: p.ownerAlias,
    });
    return this.commit(actor, project, etag, next, diff(share(project), share(next)), 'ui');
  }

  /** DELETE /projects/:id: moves the project to trash. Owner and admins only. */
  async remove(actor: Actor, id: string, ifMatch: string | undefined): Promise<void> {
    const { project } = await this.loadForWrite(actor, id, ifMatch, canDelete);
    await this.assertNotRestoring();
    await this.storage.move(keys.project(id), keys.trash(id));
    const revision = project.revision + 1;
    const at = this.clock.now();
    const trashed: Project = {
      ...project,
      revision,
      deletedAt: at,
      lastChange: {
        revision,
        by: actor.alias,
        at,
        via: 'ui',
        changes: [{ path: '', old: null, new: 'deleted' }],
      },
    };
    await this.storage.put(keys.trash(id), JSON.stringify(trashed, null, 2));
    await ignoreFailure(() => this.history.append(trashed));
    await ignoreFailure(() => this.index.remove(id));
  }

  /**
   * After a team change, recalculates the stored results of the affected projects as the system
   * (never as the person who made the change, and without revealing anything about them to that
   * person). Best effort: anything missed is repaired on the next read.
   */
  async recalculate(scope: Scope): Promise<void> {
    await ignoreFailure(async () => {
      const ctx = await this.computed.context();
      for (const key of await this.storage.list('projects/')) {
        if (key === keys.index || !key.endsWith('.json')) continue;
        await ignoreFailure(async () => {
          const raw = await this.storage.get(key);
          const parsed = raw ? projectSchema.safeParse(JSON.parse(raw.data)) : null;
          if (!parsed?.success || parsed.data.deletedAt) return;
          const p = parsed.data;
          if (scope !== 'all' && !p.members.some((m) => scope.members.includes(m.alias))) return;
          const c = await this.computed.forProject(p, ctx);
          await this.index.upsert(this.index.entryFor(p, c.project), true);
        });
      }
    });
  }

  rebuildIndex(): Promise<void> {
    return this.index.rebuild();
  }

  // ---------- internals ----------

  private async load(id: string): Promise<{ project: Project; etag: string } | null> {
    const doc = await this.storage.get(keys.project(id));
    return doc ? { project: projectSchema.parse(JSON.parse(doc.data)), etag: doc.etag } : null;
  }

  /** 404 for missing, deleted, or private-and-not-yours: never reveal that it exists. */
  private async loadVisible(actor: Actor, id: string) {
    const loaded = await this.load(id);
    if (!loaded || loaded.project.deletedAt || !canView(actor, loaded.project))
      throw new HttpError(404, 'Project not found');
    return loaded;
  }

  private async loadForWrite(
    actor: Actor,
    id: string,
    ifMatch: string | undefined,
    allowed: (a: Actor, p: Project) => boolean,
  ) {
    const loaded = await this.loadVisible(actor, id);
    if (!allowed(actor, loaded.project))
      throw new HttpError(403, 'You do not have permission to do that');
    if (!ifMatch) throw new HttpError(428, 'If-Match header required');
    if (ifMatch !== loaded.etag) throw new HttpError(409, 'Someone else changed this project');
    return loaded;
  }

  /** Repair History, bump the revision, write the commit point, then the derived data. */
  private async commit(
    actor: Actor,
    project: Project,
    etag: string,
    next: Project,
    changes: Change[],
    via: Via,
  ): Promise<Saved> {
    if (changes.length === 0) return { project, etag, warnings: [] };
    await ignoreFailure(() => this.history.repair(project)); // finish a previous interrupted save first
    const revision = project.revision + 1;
    const saved = projectSchema.parse({
      ...next,
      revision,
      lastChange: { revision, by: actor.alias, at: this.clock.now(), via, changes },
    });
    await this.assertNotRestoring();
    try {
      const { etag: newEtag } = await this.storage.put(
        keys.project(project.id),
        JSON.stringify(saved, null, 2),
        { ifMatch: etag },
      );
      // ---- commit point passed: nothing below may fail the save ----
      return { project: saved, etag: newEtag, warnings: await this.afterCommit(saved) };
    } catch (e) {
      if (e instanceof ConflictError) throw new HttpError(409, 'Someone else changed this project');
      throw e;
    }
  }

  private async afterCommit(project: Project): Promise<string[]> {
    const warnings: string[] = [];
    const attempt = async (label: string, work: () => Promise<unknown>) => {
      try {
        await work();
      } catch {
        warnings.push(`${label} will be repaired on the next read`);
      }
    };
    let summary: Awaited<ReturnType<ComputedStore['forProject']>>['project'] | null = null;
    await attempt('Calculated dates', async () => {
      summary = (await this.computed.forProject(project)).project;
    });
    await attempt('History', () => this.history.append(project));
    await attempt('The project list', () =>
      this.index.upsert(this.index.entryFor(project, summary), false),
    );
    return warnings;
  }

  /** A plan whose tasks depend on each other in a loop can't be scheduled, so it can't be saved. */
  private async assertSchedulable(p: Project): Promise<void> {
    try {
      await this.computed.validate(p);
    } catch (e) {
      if (e instanceof CycleError) throw new HttpError(400, e.message);
      throw e;
    }
  }

  private async assertNotRestoring(): Promise<void> {
    if (await this.storage.get(keys.restoreMarker)) throw new HttpError(503, 'Restore in progress');
  }
}
