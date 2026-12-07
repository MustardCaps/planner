// The ONLY file that imports temporal-polyfill. Everything else imports Temporal from here.
// When the runtimes we target ship Temporal natively, delete the fallback and the dependency.
import { Temporal as PolyfillTemporal } from 'temporal-polyfill';

export type TemporalApi = typeof PolyfillTemporal;

/** Picks the built-in Temporal if the runtime has one, otherwise the polyfill. */
export function resolveTemporal(globalObject: { Temporal?: unknown }): TemporalApi {
  return (globalObject.Temporal as TemporalApi | undefined) ?? PolyfillTemporal;
}

export const Temporal: TemporalApi = resolveTemporal(globalThis as { Temporal?: unknown });
export type PlainDate = PolyfillTemporal.PlainDate;
export type Instant = PolyfillTemporal.Instant;
