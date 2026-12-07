import { usePeople } from '@/features/team/usePeople';

/** Names for aliases, and the list of people to pick from. Falls back to the alias itself. */
export function usePeopleNames() {
  const people = usePeople().data ?? [];
  const names = new Map(people.map((p) => [p.alias, p.name]));
  return {
    people: [...people].sort((a, b) => a.name.localeCompare(b.name)),
    nameOf: (alias: string) => names.get(alias) ?? alias,
  };
}
