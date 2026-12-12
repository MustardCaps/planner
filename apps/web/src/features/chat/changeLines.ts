import type { MutationOutcome } from '@planner/schema';

const show = (v: unknown): string =>
  v === null || v === undefined || v === ''
    ? 'none'
    : typeof v === 'object'
      ? Object.entries(v)
          .filter(([key, value]) => key !== 'id' && value !== null && value !== '')
          .map(([key, value]) => `${key}: ${String(value)}`)
          .join(', ')
      : String(v);

/** The stored changes and moved dates, one readable line each. */
export function changeLines({ changes, moved }: MutationOutcome): string[] {
  const fields = changes.map(({ path, old, new: next }) => {
    const what = path.replace(/\[[^\]]*\]/g, '').replace(/\./g, ' ');
    if (old === null || old === undefined) return `${what}: add ${show(next)}`;
    return `${what}: ${show(old)} → ${show(next)}`;
  });
  const dates = moved.map(
    (d) => `${d.projectName} ${d.code} ${d.field}: ${d.from ?? 'none'} → ${d.to ?? 'none'}`,
  );
  return [...fields, ...dates];
}
