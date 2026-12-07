import { describe, expect, it } from 'vitest';
import { detailsSchema, toDetails, toValues } from './detailsFields';

const details = {
  name: 'Customer Portal',
  description: 'A portal',
  idPrefix: 'CP',
  startDate: '2026-12-07',
  targetLaunch: null,
  launchMilestoneId: null,
};

describe('project details form', () => {
  it('round-trips, turning empty fields into nulls and upper-casing the prefix', () => {
    expect(toDetails(toValues(details))).toEqual(details);
    expect(toDetails({ ...toValues(details), idPrefix: ' cp2 ' }).idPrefix).toBe('CP2');
  });

  it('checks the name, the prefix and the dates', () => {
    const ok = toValues(details);
    expect(detailsSchema.safeParse(ok).success).toBe(true);
    expect(detailsSchema.safeParse({ ...ok, name: ' ' }).success).toBe(false);
    expect(detailsSchema.safeParse({ ...ok, idPrefix: 'TOOLONGPREFIX' }).success).toBe(false);
    expect(detailsSchema.safeParse({ ...ok, idPrefix: 'C P' }).success).toBe(false);
    expect(detailsSchema.safeParse({ ...ok, startDate: '' }).success).toBe(false);
    expect(detailsSchema.safeParse({ ...ok, targetLaunch: '2026-13-01' }).success).toBe(false);
  });
});
