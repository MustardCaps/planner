import { describe, expect, it } from 'vitest';
import { taskFormSchema, toFormValues, toPatch } from './taskFields';
import { testProject } from './testProject';

const task = testProject().tasks[1]!; // CP-1.01, in progress

describe('task form conversion', () => {
  it('round-trips a task', () => {
    const patch = toPatch(toFormValues(task));
    expect(patch).toMatchObject({
      name: task.name,
      status: 'In progress',
      loe: task.loe,
      remaining: 2,
      ownerAlias: 'blake',
    });
  });

  it('turns empty fields into nulls', () => {
    const patch = toPatch({
      ...toFormValues(task),
      loe: '',
      remaining: '',
      ownerAlias: '',
      priority: '',
    });
    expect(patch).toMatchObject({ loe: null, remaining: null, ownerAlias: null, priority: null });
  });

  it('drops the date when a date is set back to automatic', () => {
    const v = { ...toFormValues(task), startMode: 'auto' as const, startDate: '2026-12-08' };
    expect(toPatch(v).start).toEqual({ mode: 'auto', date: null });
  });
});

describe('task form checks', () => {
  const ok = toFormValues(task);
  it('accepts a normal task', () => {
    expect(taskFormSchema.safeParse(ok).success).toBe(true);
  });
  it('wants a name, and a number for days', () => {
    expect(taskFormSchema.safeParse({ ...ok, name: ' ' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...ok, loe: 'abc' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...ok, loe: '1.5' }).success).toBe(true);
    expect(taskFormSchema.safeParse({ ...ok, loe: '1.' }).success).toBe(true); // mid-typing
  });
  it('needs a date when a start or end is pinned', () => {
    const r = taskFormSchema.safeParse({ ...ok, startMode: 'pinned', startDate: '' });
    expect(r.success).toBe(false);
    expect(
      taskFormSchema.safeParse({ ...ok, endMode: 'pinned', endDate: '2026-12-31' }).success,
    ).toBe(true);
  });
});
