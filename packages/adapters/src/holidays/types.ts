export interface Holiday {
  /** YYYY-MM-DD, the day people are off (the observed day, not the nominal one). */
  date: string;
  name: string;
}

/** Where company holidays come from. Built in: `none` and `us-federal`; a company can add its own. */
export interface HolidayProvider {
  /** Holidays that fall in this calendar year, sorted by date, one entry per date. */
  holidaysForYear(year: number): Promise<Holiday[]>;
}
