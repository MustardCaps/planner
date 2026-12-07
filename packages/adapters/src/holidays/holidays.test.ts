import { describe, expect, it } from 'vitest';
import { holidaysContract } from '../../contracts/holidays.contract.js';
import { noHolidays, usFederalHolidays } from './index.js';

holidaysContract('none', noHolidays);
holidaysContract('us-federal', usFederalHolidays);

describe('none', () => {
  it('has no holidays', async () => {
    expect(await noHolidays().holidaysForYear(2026)).toEqual([]);
  });
});

describe('us-federal', () => {
  it('has the eleven federal holidays, observed on a weekday', async () => {
    const dates = (await usFederalHolidays().holidaysForYear(2026)).map((h) => h.date);
    expect(dates).toEqual([
      '2026-01-01', // New Year's Day (Thursday)
      '2026-01-19', // Martin Luther King Jr. Day
      '2026-02-16', // Presidents' Day
      '2026-05-25', // Memorial Day
      '2026-06-19', // Juneteenth (Friday)
      '2026-07-03', // Independence Day: July 4 is a Saturday, so Friday
      '2026-09-07', // Labor Day
      '2026-10-12', // Columbus Day
      '2026-11-11', // Veterans Day (Wednesday)
      '2026-11-26', // Thanksgiving
      '2026-12-25', // Christmas Day (Friday)
    ]);
  });

  it('observes a Sunday holiday on the Monday after', async () => {
    const dates = (await usFederalHolidays().holidaysForYear(2027)).map((h) => h.date);
    expect(dates).toContain('2027-07-05'); // July 4, 2027 is a Sunday
    expect(dates).toContain('2027-12-24'); // Christmas 2027 is a Saturday: Friday
    expect(dates).toContain('2027-06-18'); // Juneteenth 2027 is a Saturday: Friday
  });

  it('puts New Year’s Day observed in the previous year when Jan 1 is a Saturday', async () => {
    const provider = usFederalHolidays();
    expect((await provider.holidaysForYear(2027)).map((h) => h.date)).toContain('2027-12-31');
    expect((await provider.holidaysForYear(2028)).map((h) => h.date)).not.toContain('2028-01-01');
  });
});
