import { describe, expect, it } from 'vitest';
import { forecastText } from './forecastText';

describe('forecastText', () => {
  it('shows progress and a concrete forecast', () => {
    expect(
      forecastText({
        percentComplete: 40,
        launchForecast: { date: '2026-12-10', kind: 'concrete', reason: null },
      }),
    ).toBe('40% complete · launch forecast Thu 12/10');
  });

  it('says "Earliest possible" for a lower bound', () => {
    expect(
      forecastText({
        percentComplete: 10,
        launchForecast: { date: '2026-12-10', kind: 'earliestPossible', reason: 'x' },
      }),
    ).toBe('10% complete · Earliest possible Thu 12/10');
  });

  it('always gives the reason when there is no forecast', () => {
    expect(
      forecastText({
        percentComplete: null,
        launchForecast: { date: null, kind: 'none', reason: 'the project has no tasks' },
      }),
    ).toBe('No forecast: the project has no tasks');
    expect(forecastText({ percentComplete: null, launchForecast: null })).toBe(
      'No forecast: nothing is scheduled yet',
    );
  });

  it('leaves progress out when no task has an estimate', () => {
    expect(
      forecastText({
        percentComplete: null,
        launchForecast: { date: '2026-12-10', kind: 'concrete', reason: null },
      }),
    ).toBe('launch forecast Thu 12/10');
  });
});
