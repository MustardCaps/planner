import { randomUUID } from 'node:crypto';
import { canEditPlan, type Actor } from '@planner/permissions';
import {
  CycleError,
  applyActuals,
  draftSections,
  mondayOf,
  statusFacts,
  WorkCalendar,
  type Calculation,
} from '@planner/scheduler';
import {
  PLAN_FIELDS,
  Temporal,
  previewDoc,
  type Mutation,
  type MutationOutcome,
  type PreviewDoc,
  type Project,
} from '@planner/schema';
import { ConflictError, type Storage } from '@planner/adapters';
import type { Clock } from '../clock.js';
import { diff } from '../diff.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import type { CalendarService } from './calendar.js';
import { applyToProject, findTask } from './mutationApply.js';
import { movedDates } from './movedDates.js';
import type { Via } from './projectBase.js';
import type { ProjectService } from './projects.js';
import { ignoreFailure } from './projectBase.js';

export const PREVIEW_MINUTES = 15;
type Plan = Exclude<Mutation, { tool: 'add_time_off' | 'set_baseline' }>;
type Calc = Pick<Calculation, 'tasks' | 'milestones' | 'project'>;

/** The fields POST /calendar/time-off takes: a time-off mutation without its `tool` tag. */
const timeOffFields = (m: Extract<Mutation, { tool: 'add_time_off' }>) => ({
  alias: m.alias,
  type: m.type,
  from: m.from,
  to: m.to,
  countsAsUnavailable: m.countsAsUnavailable,
  note: m.note,
});

const pick = (p: Project) => Object.fromEntries(PLAN_FIELDS.map((f) => [f, p[f]]));

/** What a mutation says, in a sentence: used for the summary the tools and the chat panel show. */
function describe(m: Mutation, p: Project | null): string {
  switch (m.tool) {
    case 'update_task': {
      const code = p ? findTask(p, m.task).code : m.task;
      const bits = [
        m.status && `status → ${m.status}`,
        m.remaining !== undefined && `remaining → ${m.remaining ?? 'none'}`,
        m.ownerAlias !== undefined && `owner → ${m.ownerAlias ?? 'nobody'}`,
        m.notes !== undefined && 'notes changed',
      ].filter(Boolean);
      return `${code}: ${bits.join(', ')}`;
    }
    case 'add_task':
      return `Add task "${m.name}"`;
    case 'add_dependency':
      return `${m.task} now waits on ${m.predecessor}`;
    case 'add_raid_item':
      return `Add ${m.type || m.category} "${m.description.slice(0, 60)}"`;
    case 'update_raid_item':
      return `Update RAID item ${m.raid}`;
    case 'add_time_off':
      return `${m.alias ?? 'You'}: ${m.type} ${m.from} to ${m.to}`;
    case 'set_baseline':
      return `Set baseline "${m.label}"`;
    case 'draft_weekly_status':
      return `Draft the status for the week of ${m.weekOf}`;
  }
}

/**
 * The writes and previews that MCP tools (and, in Phase 10, the chatbot) use. A write is an
 * ordinary save through ProjectService or CalendarService, so every permission, revision and
 * History rule still applies; a preview runs the same mutation on a copy and stores what it shows.
 */
export class MutationService {
  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
    private readonly projects: ProjectService,
    private readonly calendar: CalendarService,
  ) {}

  // ---------- writes ----------

  async apply(
    actor: Actor,
    m: Mutation,
    via: Via,
    expected?: PreviewDoc['target'],
  ): Promise<MutationOutcome> {
    if (m.tool === 'add_time_off') return this.applyTimeOff(actor, m);
    const { project, etag } = await this.projects.loadVisible(actor, m.projectId);
    // Someone saved between the check and now: the person has not seen this version.
    if (expected?.kind === 'project' && expected.revision !== project.revision)
      throw new ConflictError(keys.project(project.id));
    const before = await this.projects.computed.forProject(project);
    const saved =
      m.tool === 'set_baseline'
        ? await this.projects.setBaseline(actor, m.projectId, { label: m.label }, etag, via)
        : await this.projects.savePlan(
            actor,
            m.projectId,
            await this.plannedProject(project, m),
            etag,
            via,
          );
    const after = await this.projects.computed.forProject(saved.project);
    return {
      summary: describe(m, project),
      changes: saved.project.revision === project.revision ? [] : saved.project.lastChange.changes,
      moved: movedDates(saved.project, before, after),
      warnings: saved.warnings,
    };
  }

  private async applyTimeOff(
    actor: Actor,
    m: Extract<Mutation, { tool: 'add_time_off' }>,
  ): Promise<MutationOutcome> {
    const alias = m.alias ?? actor.alias;
    const affected = await this.visibleProjectsWith(actor, alias);
    const before = new Map(
      await Promise.all(
        affected.map(async (p) => [p.id, await this.projects.computed.forProject(p)] as const),
      ),
    );
    const view = await this.calendar.addTimeOff(actor, timeOffFields(m));
    const ctx = await this.projects.computed.context();
    const moved = (
      await Promise.all(
        affected.map(async (p) =>
          movedDates(p, before.get(p.id)!, await this.projects.computed.forProject(p, ctx)),
        ),
      )
    ).flat();
    return {
      summary: describe(m, null),
      changes: [
        { path: `timeOff[${view.id}]`, old: null, new: { alias, from: view.from, to: view.to } },
      ],
      moved,
      warnings: [],
    };
  }

  // ---------- previews ----------

  /** Works out what a mutation would do and stores it for 15 minutes. Never writes to the plan. */
  async preview(actor: Actor, m: Mutation): Promise<PreviewDoc> {
    const built = await this.build(actor, m);
    const now = this.clock.now();
    const doc = previewDoc.parse({
      ...built,
      id: randomUUID(),
      user: actor.alias,
      createdAt: now,
      expiresAt: Temporal.Instant.from(now).add({ minutes: PREVIEW_MINUTES }).toString(),
    });
    await this.storage.put(keys.preview(doc.id), JSON.stringify(doc, null, 2), {
      ifNoneMatch: '*',
    });
    await ignoreFailure(() => this.sweepExpired());
    return doc;
  }

  /** What a mutation would do now, and what that answer depends on. Stores nothing. */
  async build(
    actor: Actor,
    m: Mutation,
  ): Promise<Pick<PreviewDoc, 'mutation' | 'target' | 'inputs' | 'outcome'>> {
    // A drafted status is written once, here, so Apply saves the very text that was shown.
    if (m.tool === 'draft_weekly_status' && !m.sections) {
      const { project } = await this.projects.loadVisible(actor, m.projectId);
      m = { ...m, sections: await this.draftedSections(project, m.weekOf) };
    }
    const ctx = await this.projects.computed.context();
    let outcome: MutationOutcome;
    let projectRevisions: Record<string, number> = {};
    let storedTarget: PreviewDoc['target'];

    if (m.tool !== 'add_time_off') {
      const { project } = await this.projects.loadVisible(actor, m.projectId);
      if (!canEditPlan(actor, project))
        throw new HttpError(403, 'You do not have permission to do that');
      storedTarget = { kind: 'project', projectId: project.id, revision: project.revision };
      projectRevisions = { [project.id]: project.revision };
      outcome = await this.previewProject(project, m, ctx);
    } else {
      const entry = await this.calendar.buildTimeOff(actor, timeOffFields(m));
      const alias = entry.alias;
      const affected = await this.visibleProjectsWith(actor, alias);
      const calendar = ctx.calendar ?? {
        schemaVersion: 1 as const,
        timeOff: [],
        extraHolidays: [],
        blockedWindows: [],
      };
      const withEntry = {
        ...ctx,
        calendar: { ...calendar, timeOff: [...calendar.timeOff, entry] },
      };
      const moved = [];
      for (const p of affected) {
        projectRevisions[p.id] = p.revision;
        moved.push(
          ...movedDates(
            p,
            await this.projects.computed.calculate(p, ctx),
            await this.projects.computed.calculate(p, withEntry),
          ),
        );
      }
      storedTarget = { kind: 'calendar', etag: ctx.asOf.calendarEtag };
      outcome = {
        summary: describe(m, null),
        changes: [
          { path: `timeOff[new]`, old: null, new: { alias, from: entry.from, to: entry.to } },
        ],
        moved,
        warnings: [],
      };
    }

    return {
      mutation: m,
      target: storedTarget,
      inputs: {
        today: ctx.asOf.today,
        calendarEtag: ctx.asOf.calendarEtag,
        peopleEtag: ctx.asOf.peopleEtag,
        projectRevisions,
      },
      outcome,
    };
  }

  private async previewProject(
    project: Project,
    m: Plan | Extract<Mutation, { tool: 'set_baseline' }>,
    ctx: Awaited<ReturnType<ProjectService['computed']['context']>>,
  ): Promise<MutationOutcome> {
    const calc = this.projects.computed;
    if (m.tool === 'set_baseline') {
      return {
        summary: describe(m, project),
        changes: [{ path: 'baselines[new]', old: null, new: { label: m.label, active: true } }],
        moved: [],
        warnings: [],
      };
    }
    const next = await this.plannedProject(project, m);
    const after: Project = {
      ...next,
      tasks: applyActuals(project.tasks, next.tasks, ctx.asOf.today),
    };
    const run = async (p: Project): Promise<Calc> => {
      try {
        return await calc.calculate(p, ctx);
      } catch (e) {
        if (e instanceof CycleError) throw new HttpError(400, e.message);
        throw e;
      }
    };
    return {
      summary: describe(m, project),
      changes: diff(pick(project), pick(after)),
      moved: movedDates(after, await run(project), await run(after)),
      warnings: [],
    };
  }

  /** The plan with the mutation applied (before actual dates follow status): what savePlan takes. */
  private async plannedProject(project: Project, m: Plan): Promise<Project> {
    if (m.tool === 'draft_weekly_status') {
      if (mondayOf(m.weekOf) !== m.weekOf) throw new HttpError(400, 'A week starts on a Monday');
      const drafted = m.sections ?? (await this.draftedSections(project, m.weekOf));
      return applyToProject(project, { ...m, sections: drafted }, randomUUID);
    }
    return applyToProject(project, m, randomUUID);
  }

  /** The week's highlights, lowlights and asks, written from the plan like the Weekly Status tab does. */
  private async draftedSections(project: Project, weekOf: string) {
    const computed = this.projects.computed;
    const ctx = await computed.context();
    const facts = statusFacts(
      project,
      await computed.calculate(project, ctx),
      new WorkCalendar(await computed.calendarConfig(project, ctx)),
      weekOf,
      await this.projects.history.read(project.id),
    );
    return draftSections(facts);
  }

  // ---------- helpers ----------

  /** The projects `actor` may see that `alias` is a member of: what a time-off change can move. */
  private async visibleProjectsWith(actor: Actor, alias: string): Promise<Project[]> {
    const found: Project[] = [];
    for (const key of await this.storage.list('projects/')) {
      if (key === keys.index || !key.endsWith('.json')) continue;
      const id = key.slice('projects/'.length, -'.json'.length);
      const loaded = await this.projects.loadVisible(actor, id).catch(() => null);
      if (loaded?.project.members.some((x) => x.alias === alias)) found.push(loaded.project);
    }
    return found;
  }

  private async sweepExpired(): Promise<void> {
    // Kept for a day after expiring, so a late Apply can still offer a fresh preview.
    const cutoff = Temporal.Instant.from(this.clock.now()).subtract({ hours: 24 });
    for (const key of await this.storage.list(keys.previewPrefix)) {
      const raw = await this.storage.get(key);
      const parsed = raw ? previewDoc.safeParse(JSON.parse(raw.data)) : null;
      if (!parsed?.success || Temporal.Instant.compare(parsed.data.expiresAt, cutoff) < 0)
        await this.storage.delete(key);
    }
  }
}
