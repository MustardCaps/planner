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
