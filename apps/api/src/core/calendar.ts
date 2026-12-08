import { randomUUID } from 'node:crypto';
import type { HolidayProvider, Storage } from '@planner/adapters';
import {
  canEditHolidaysAndWindows,
  canEditTimeOff,
  canSeeTimeOffDetail,
  type Actor,
} from '@planner/permissions';
import {
  SCHEMA_VERSION,
  blockedWindowsInput,
  calendarDoc,
  holidaysInput,
  peopleDoc,
  timeOffInput,
  timeOffUpdate,
  toPlainDate,
  type CalendarDoc,
  type CalendarView,
  type HolidayView,
  type TimeOffView,
} from '@planner/schema';
import type { Clock } from '../clock.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import { updateDocument } from './updateDocument.js';

/** Which projects a change can affect: those with these people as members, or all of them. */
export type Scope = { members: string[] } | 'all';
type Doc = CalendarDoc;
const emptyDoc = (): Doc => ({
  schemaVersion: SCHEMA_VERSION,
  timeOff: [],
  extraHolidays: [],
  blockedWindows: [],
});

/** The team calendar: time off and on-call, holidays, and blocked windows. */
export class CalendarService {
  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
    private readonly holidays: HolidayProvider,
    /** Called after each change so affected projects are recalculated (best effort). */
    private readonly changed: (scope: Scope) => Promise<void>,
  ) {}

  /** Everyone sees dates and availability; type and note only for your own entries, or as admin. */
  async view(actor: Actor): Promise<CalendarView> {
    const doc = await this.read();
    return {
      timeOff: doc.timeOff.map((t) => this.viewOf(actor, t)),
      holidays: await this.holidayViews(doc),
      blockedWindows: doc.blockedWindows,
    };
  }

  /** Checks a new time-off entry (who may add it, and for whom) and builds it, without saving. */
  async buildTimeOff(actor: Actor, raw: unknown) {
    const input = timeOffInput.parse(raw);
    const alias = input.alias ?? actor.alias;
    if (!canEditTimeOff(actor, alias))
      throw new HttpError(403, 'You can only add your own time off');
    if (alias !== actor.alias && !(await this.isPerson(alias)))
      throw new HttpError(400, `${alias} is not on the People page`);
    return {
      id: randomUUID(),
      alias,
      type: input.type,
      from: input.from,
      to: input.to,
      countsAsUnavailable: input.countsAsUnavailable,
      note: input.note,
    };
  }

  async addTimeOff(actor: Actor, raw: unknown): Promise<TimeOffView> {
    const entry = await this.buildTimeOff(actor, raw);
    await this.modify((doc) => ({
      doc: { ...doc, timeOff: [...doc.timeOff, entry] },
      result: null,
    }));
    await this.changed({ members: [entry.alias] });
    return this.viewOf(actor, entry);
  }

  async updateTimeOff(actor: Actor, id: string, raw: unknown): Promise<TimeOffView> {
    const input = timeOffUpdate.parse(raw);
    const { entry, alias } = await this.modify((doc) => {
      const old = this.find(doc, id);
      this.assertCanEdit(actor, old.alias);
      const entry = { ...old, ...input };
      return {
        doc: { ...doc, timeOff: doc.timeOff.map((t) => (t.id === id ? entry : t)) },
        result: { entry, alias: old.alias },
      };
    });
    await this.changed({ members: [alias] });
    return this.viewOf(actor, entry);
  }

  async deleteTimeOff(actor: Actor, id: string): Promise<void> {
    const alias = await this.modify((doc) => {
      const old = this.find(doc, id);
      this.assertCanEdit(actor, old.alias);
      return {
        doc: { ...doc, timeOff: doc.timeOff.filter((t) => t.id !== id) },
        result: old.alias,
      };
    });
    await this.changed({ members: [alias] });
  }

  async setHolidays(actor: Actor, raw: unknown): Promise<CalendarView> {
    this.assertAdmin(actor);
    const { extraHolidays } = holidaysInput.parse(raw);
    await this.modify((doc) => ({ doc: { ...doc, extraHolidays }, result: null }));
    await this.changed('all');
    return this.view(actor);
  }

  async setBlockedWindows(actor: Actor, raw: unknown): Promise<CalendarView> {
    this.assertAdmin(actor);
    const { blockedWindows } = blockedWindowsInput.parse(raw);
    await this.modify((doc) => ({ doc: { ...doc, blockedWindows }, result: null }));
    await this.changed('all');
    return this.view(actor);
  }

  // ---------- internals ----------

  private modify<R>(change: (doc: Doc) => { doc: Doc; result: R }): Promise<R> {
    return updateDocument(
      this.storage,
      keys.calendar,
      (d) => calendarDoc.parse(d),
      emptyDoc,
      change,
    );
  }

  private async read(): Promise<Doc> {
    const raw = await this.storage.get(keys.calendar);
    return raw ? calendarDoc.parse(JSON.parse(raw.data)) : emptyDoc();
  }

  private find(doc: Doc, id: string) {
    const entry = doc.timeOff.find((t) => t.id === id);
    if (!entry) throw new HttpError(404, 'Time off not found');
    return entry;
  }

  private assertCanEdit(actor: Actor, alias: string): void {
    if (!canEditTimeOff(actor, alias))
      throw new HttpError(403, 'You can only change your own time off');
  }

  private assertAdmin(actor: Actor): void {
    if (!canEditHolidaysAndWindows(actor)) throw new HttpError(403, 'Admins only');
  }

  private async isPerson(alias: string): Promise<boolean> {
    const raw = await this.storage.get(keys.people);
    return !!raw && peopleDoc.parse(JSON.parse(raw.data)).people.some((p) => p.alias === alias);
  }

  private viewOf(actor: Actor, t: Doc['timeOff'][number]): TimeOffView {
    const base = {
      id: t.id,
      alias: t.alias,
      from: t.from,
      to: t.to,
      countsAsUnavailable: t.countsAsUnavailable,
    };
    return canSeeTimeOffDetail(actor, t.alias) ? { ...base, type: t.type, note: t.note } : base;
  }

  /** Provider holidays for last year to two years ahead, with the admins' additions and removals. */
  private async holidayViews(doc: Doc): Promise<HolidayView[]> {
    const year = toPlainDate(this.clock.today()).year;
    const byDate = new Map<string, HolidayView>();
    for (let y = year - 1; y <= year + 2; y += 1) {
      for (const h of await this.holidays.holidaysForYear(y)) {
        byDate.set(h.date, { date: h.date, name: h.name, removed: false, added: false });
      }
    }
    for (const x of doc.extraHolidays) {
      const existing = byDate.get(x.date);
      if (x.removed)
        byDate.set(x.date, {
          date: x.date,
          name: existing?.name ?? x.name,
          removed: true,
          added: false,
        });
      else byDate.set(x.date, { date: x.date, name: x.name, removed: false, added: true });
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
}
