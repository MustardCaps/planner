import { dateString } from '@planner/schema';
import { z } from 'zod';
import type { Task } from './planEdits';

/** What the task panel's inputs hold: text, so a half-typed "1." isn't rewritten as you type. */
export interface TaskFormValues {
  name: string;
  workstreamId: string;
  priority: string;
  status: Task['status'];
  ownerAlias: string;
  alsoInvolved: string[];
  loe: string;
  remaining: string;
  startMode: 'auto' | 'pinned';
  startDate: string;
  endMode: 'auto' | 'pinned';
  endDate: string;
  actualStart: string;
  actualFinish: string;
  notes: string;
}

const days = z
  .string()
  .refine((s) => s === '' || (/^\d+(\.\d*)?$/.test(s) && Number(s) >= 0), 'Enter a number of days');
const optionalDate = z
  .string()
  .refine((s) => s === '' || dateString.safeParse(s).success, 'Pick a date');

export const taskFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Give the task a name'),
    workstreamId: z.string().min(1),
    priority: z.string(),
    status: z.enum(['Not started', 'In progress', 'Blocked', 'Done']),
    ownerAlias: z.string(),
    alsoInvolved: z.array(z.string()),
    loe: days,
    remaining: days,
    startMode: z.enum(['auto', 'pinned']),
    startDate: optionalDate,
    endMode: z.enum(['auto', 'pinned']),
    endDate: optionalDate,
    actualStart: optionalDate,
    actualFinish: optionalDate,
    notes: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.startMode === 'pinned' && !v.startDate)
      ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'Pick the start date' });
    if (v.endMode === 'pinned' && !v.endDate)
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Pick the end date' });
  });

const text = (n: number | null) => (n === null ? '' : String(n));
const num = (s: string) => (s === '' ? null : Number(s));

export function toFormValues(t: Task): TaskFormValues {
  return {
    name: t.name,
    workstreamId: t.workstreamId,
    priority: t.priority ?? '',
    status: t.status,
    ownerAlias: t.ownerAlias ?? '',
    alsoInvolved: t.alsoInvolved,
    loe: text(t.loe),
    remaining: text(t.remaining),
    startMode: t.start.mode,
    startDate: t.start.date ?? '',
    endMode: t.end.mode,
    endDate: t.end.date ?? '',
    actualStart: t.actualStart ?? '',
    actualFinish: t.actualFinish ?? '',
    notes: t.notes,
  };
}

export function toPatch(v: TaskFormValues): Partial<Task> {
  return {
    name: v.name.trim(),
    workstreamId: v.workstreamId,
    priority: v.priority === '' ? null : (v.priority as Task['priority']),
    status: v.status,
    ownerAlias: v.ownerAlias === '' ? null : v.ownerAlias,
    alsoInvolved: v.alsoInvolved,
    loe: num(v.loe),
    remaining: num(v.remaining),
    start: { mode: v.startMode, date: v.startMode === 'pinned' ? v.startDate : null },
    end: { mode: v.endMode, date: v.endMode === 'pinned' ? v.endDate : null },
    actualStart: v.actualStart === '' ? null : v.actualStart,
    actualFinish: v.actualFinish === '' ? null : v.actualFinish,
    notes: v.notes,
  };
}
