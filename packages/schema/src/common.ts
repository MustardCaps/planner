import { z } from 'zod';

export const SCHEMA_VERSION = 1;

export const alias = z.string().min(1).max(64);
export const id = z.string().min(1).max(64);

/** concrete = a date; earliestPossible = a lower bound; none = no forecast (with a reason). */
export const forecastKind = z.enum(['concrete', 'earliestPossible', 'none']);
export type ForecastKind = z.infer<typeof forecastKind>;

export const changeVia = z.enum(['ui', 'mcp', 'chatbot', 'import']);
export type ChangeVia = z.infer<typeof changeVia>;
