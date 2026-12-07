import { peopleDoc, person, type Person, type PersonUpdate } from '@planner/schema';
import { z } from 'zod';
import { http } from './client';

export async function listPeople(): Promise<Person[]> {
  return peopleDoc.parse((await http.get('/people')).data).people;
}

export async function addPerson(input: Person): Promise<Person> {
  const res = await http.post('/people', input);
  return z.object({ person }).parse(res.data).person;
}

export async function updatePerson(alias: string, input: PersonUpdate): Promise<Person> {
  const res = await http.put(`/people/${encodeURIComponent(alias)}`, input);
  return z.object({ person }).parse(res.data).person;
}

export async function removePerson(alias: string): Promise<void> {
  await http.delete(`/people/${encodeURIComponent(alias)}`);
}

/** People from the company directory; empty when none is configured. */
export async function searchDirectory(query: string): Promise<Person[]> {
  const res = await http.get('/people/search', { params: { q: query } });
  return z.object({ results: z.array(person) }).parse(res.data).results;
}
