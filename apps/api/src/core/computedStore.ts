import type { HolidayProvider, Storage } from '@planner/adapters';
import { calculate, CycleError, type Calculation, type ScheduleInput } from '@planner/scheduler';
import {
  calendarDoc,
  computedDoc,
  settingsDoc,
  defaultSettings,
  toPlainDate,
  type ComputedDoc,
  type Project,
} from '@planner/schema';
import type { Clock } from '../clock.js';
import { keys } from '../keys.js';

export interface ComputedOptions {
  /** 0 = Sunday ... 6 = Saturday. */
  workWeek: readonly number[];
  holidays: HolidayProvider;
  /** Identifies the work week and holiday provider; a change recalculates every plan. */
  key: string;
}

/** What the answer depends on besides the project itself. Read once per request. */
export interface Context {
  asOf: ComputedDoc['asOf'];
  calendar: ReturnType<typeof calendarDoc.parse> | null;
  redAfterWorkingDays: number;
}

const emptyProject: ComputedDoc['project'] = {
  health: null,
  healthReason: null,
  percentComplete: null,
  launchForecast: null,
  varianceWd: null,
};

/**
 * computed/<id>.json is a cache of the scheduler's output. It records what it was computed from;
 * when the revision, today, or the calendar, people or settings ETags differ, it is recalculated
 * and rewritten with a plain put. It never touches the project file, so a recalculation can't
 * cause a 409.
 */
export class ComputedStore {
  private readonly holidayCache = new Map<number, string[]>();

  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
    private readonly options: ComputedOptions,
  ) {}

  async context(): Promise<Context> {
    const [cal, people, settings] = await Promise.all([
      this.storage.get(keys.calendar),
      this.storage.get(keys.people),
      this.storage.get(keys.settings),
    ]);
    const parsedCalendar = cal ? calendarDoc.safeParse(JSON.parse(cal.data)) : null;
    const parsedSettings = settings ? settingsDoc.safeParse(JSON.parse(settings.data)) : null;
    return {
      asOf: {
        today: this.clock.today(),
        calendarEtag: cal?.etag ?? null,
        peopleEtag: people?.etag ?? null,
        settingsEtag: settings?.etag ?? null,
        configKey: this.options.key,
      },
      calendar: parsedCalendar?.success ? parsedCalendar.data : null,
      redAfterWorkingDays: (parsedSettings?.success ? parsedSettings.data : defaultSettings())
        .health.redAfterWorkingDays,
    };
  }

  /** Runs the scheduler. Throws CycleError if tasks depend on each other in a loop. */
  async calculate(
    p: Project,
    ctx: Context,
    previousFinishes?: Record<string, string>,
  ): Promise<Calculation> {
    const input: ScheduleInput = {
      project: p,
      calendar: await this.calendarConfig(p, ctx),
      today: ctx.asOf.today,
      health: { redAfterWorkingDays: ctx.redAfterWorkingDays },
      ...(previousFinishes ? { previousFinishes } : {}),
    };
    return calculate(input);
  }

  /** The working calendar the scheduler uses for this project. */
  async calendarConfig(p: Project, ctx: Context): Promise<ScheduleInput['calendar']> {
    return {
      workWeek: this.options.workWeek,
      holidays: await this.holidaysFor(p, ctx),
      timeOff: ctx.calendar?.timeOff ?? [],
      blockedWindows: ctx.calendar?.blockedWindows ?? [],
    };
  }

  /** Checks that the plan can be scheduled, before it is saved. */
  async validate(p: Project): Promise<void> {
    await this.calculate(p, await this.context());
  }

  async forProject(p: Project, ctx?: Context): Promise<ComputedDoc> {
    const c = ctx ?? (await this.context());
    const stored = await this.storage.get(keys.computed(p.id));
    let previous: ComputedDoc | null = null;
    if (stored) {
      const parsed = computedDoc.safeParse(JSON.parse(stored.data));
      if (parsed.success) {
        previous = parsed.data;
        if (
          previous.projectRevision === p.revision &&
          JSON.stringify(previous.asOf) === JSON.stringify(c.asOf)
        ) {
          return previous;
        }
      }
    }
    const previousFinishes = Object.fromEntries(
      Object.entries(previous?.tasks ?? {}).flatMap(([id, t]) =>
        t.finish ? [[id, t.finish]] : [],
      ),
    );
    let fresh: ComputedDoc;
    try {
      const r = await this.calculate(p, c, previousFinishes);
      fresh = {
        projectId: p.id,
        projectRevision: p.revision,
        asOf: c.asOf,
        tasks: r.tasks,
        milestones: r.milestones,
        project: r.project,
      };
    } catch (e) {
      if (!(e instanceof CycleError)) throw e;
      // A stored plan with a loop (it can't be saved through the API): show the problem, cache nothing.
      return {
        projectId: p.id,
        projectRevision: p.revision,
        asOf: c.asOf,
        tasks: {},
        milestones: {},
        project: { ...emptyProject, healthReason: e.message },
      };
    }
    try {
      await this.storage.put(keys.computed(p.id), JSON.stringify(fresh, null, 2));
    } catch {
      /* a cache: rewritten on the next read */
    }
    return fresh;
  }

  /** Holidays from the provider plus the Calendar page's additions, over the span the plan can reach. */
  private async holidaysFor(p: Project, ctx: Context): Promise<string[]> {
    const first = Math.min(toPlainDate(p.startDate).year, toPlainDate(ctx.asOf.today).year) - 1;
    const last = Math.max(toPlainDate(p.startDate).year, toPlainDate(ctx.asOf.today).year) + 7;
    const dates = new Set<string>();
    for (let year = first; year <= last; year += 1) {
      let list = this.holidayCache.get(year);
      if (!list) {
        list = (await this.options.holidays.holidaysForYear(year)).map((h) => h.date);
        this.holidayCache.set(year, list);
      }
      for (const d of list) dates.add(d);
    }
    for (const h of ctx.calendar?.extraHolidays ?? []) {
      if (h.removed) dates.delete(h.date);
      else dates.add(h.date);
    }
    return [...dates];
  }
}
