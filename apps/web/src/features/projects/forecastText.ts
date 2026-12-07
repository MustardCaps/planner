import { formatShortDate } from '@planner/scheduler';
import type { ProjectCard } from '@planner/schema';

/** The line under a card's progress bar: progress and launch forecast, or why there is none. */
export function forecastText(
  card: Pick<ProjectCard, 'percentComplete' | 'launchForecast'>,
): string {
  const f = card.launchForecast;
  if (!f || f.kind === 'none' || !f.date)
    return `No forecast: ${f?.reason ?? 'nothing is scheduled yet'}`;
  const progress = card.percentComplete === null ? '' : `${card.percentComplete}% complete · `;
  return f.kind === 'concrete'
    ? `${progress}launch forecast ${formatShortDate(f.date)}`
    : `${progress}Earliest possible ${formatShortDate(f.date)}`;
}

/**
 * Days late or early against the baseline: "+3 wd", "-2 wd" or "On baseline". A forecast that is only
 * "earliest possible" is a lower bound, so it reads "≥ +3 wd". Null when there is nothing to compare.
 */
export function varianceText(
  wd: number | null | undefined,
  kind: string | null | undefined,
): string | null {
  if (wd === null || wd === undefined || kind === 'none') return null;
  if (wd === 0 && kind !== 'earliestPossible') return 'On baseline';
  const text = `${wd >= 0 ? '+' : '−'}${Math.abs(wd)} wd`;
  return kind === 'earliestPossible' ? `≥ ${text}` : text;
}
