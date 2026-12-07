import type { HolidayProvider } from './types.js';

/** No holidays. Admins can still add their own on the Calendar page. */
export const noHolidays = (): HolidayProvider => ({ holidaysForYear: async () => [] });
