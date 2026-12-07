import type { Change } from '@planner/schema';

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
}

const keyed = (v: unknown[]): v is Record<string, unknown>[] =>
  v.every((x) => isObj(x) && typeof x.id === 'string');

/** Field-level changes between two JSON values. Arrays of objects with an `id` are matched by id. */
export function diff(oldV: unknown, newV: unknown, path = ''): Change[] {
  if (deepEqual(oldV, newV)) return [];
  if (isObj(oldV) && isObj(newV)) {
    const names = [...new Set([...Object.keys(oldV), ...Object.keys(newV)])].sort();
    return names.flatMap((k) => diff(oldV[k], newV[k], path ? `${path}.${k}` : k));
  }
  if (Array.isArray(oldV) && Array.isArray(newV) && keyed(oldV) && keyed(newV)) {
    const ids = [...new Set([...oldV, ...newV].map((x) => String(x.id)))];
    return ids.flatMap((id) =>
      diff(
        oldV.find((x) => x.id === id) ?? null,
        newV.find((x) => x.id === id) ?? null,
        `${path}[${id}]`,
      ),
    );
  }
  return [{ path, old: oldV ?? null, new: newV ?? null }];
}
