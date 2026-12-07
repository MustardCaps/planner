import { peopleDoc } from '@planner/schema';
import { http } from './client';

export async function listPeople() {
  return peopleDoc.parse((await http.get('/people')).data).people;
}
