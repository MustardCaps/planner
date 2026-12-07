import type { DirectoryPerson, DirectoryProvider, Storage } from '@planner/adapters';
import type { Actor } from '@planner/permissions';
import {
  SCHEMA_VERSION,
  peopleDoc,
  personInput,
  personUpdate,
  type PeopleDoc,
  type Person,
} from '@planner/schema';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import type { Scope } from './calendar.js';
import { updateDocument } from './updateDocument.js';

const emptyDoc = (): PeopleDoc => ({ schemaVersion: SCHEMA_VERSION, people: [] });

/** The People page: who is on the team. Names and emails are visible to every signed-in person. */
export class PeopleService {
  constructor(
    private readonly storage: Storage,
    private readonly directory: DirectoryProvider,
    private readonly changed: (scope: Scope) => Promise<void>,
  ) {}

  async list(): Promise<PeopleDoc> {
    const raw = await this.storage.get(keys.people);
    return raw ? peopleDoc.parse(JSON.parse(raw.data)) : emptyDoc();
  }

  /** Searches the company directory when one is configured; empty with the manual provider. */
  search(query: string): Promise<DirectoryPerson[]> {
    return this.directory.search(query.slice(0, 200));
  }

  get searchable(): boolean {
    return this.directory.searchable;
  }

  /** Any signed-in person can add someone to the team. */
  async add(raw: unknown): Promise<Person> {
    const person = personInput.parse(raw);
    await this.modify((doc) => {
      if (doc.people.some((p) => p.alias === person.alias))
        throw new HttpError(409, `${person.alias} is already on the team`);
      return { doc: { ...doc, people: [...doc.people, person] }, result: null };
    });
    await this.changed('all');
    return person;
  }

  /** A person can change their own name; admins can change anyone's name or email. */
  async update(actor: Actor, alias: string, raw: unknown): Promise<Person> {
    const input = personUpdate.parse(raw);
    const isSelf = actor.alias === alias;
    if (!actor.isAdmin && !isSelf) throw new HttpError(403, 'You can only edit your own name');
    if (!actor.isAdmin && input.email !== undefined)
      throw new HttpError(403, 'Only admins can change an email address');
    const updated = await this.modify((doc) => {
      const old = doc.people.find((p) => p.alias === alias);
      if (!old) throw new HttpError(404, 'Person not found');
      const next = { ...old, ...input };
      return {
        doc: { ...doc, people: doc.people.map((p) => (p.alias === alias ? next : p)) },
        result: next,
      };
    });
    await this.changed('all');
    return updated;
  }

  async remove(actor: Actor, alias: string): Promise<void> {
    if (!actor.isAdmin) throw new HttpError(403, 'Admins only');
    await this.modify((doc) => {
      if (!doc.people.some((p) => p.alias === alias)) throw new HttpError(404, 'Person not found');
      return { doc: { ...doc, people: doc.people.filter((p) => p.alias !== alias) }, result: null };
    });
    await this.changed('all');
  }

  private modify<R>(change: (doc: PeopleDoc) => { doc: PeopleDoc; result: R }): Promise<R> {
    return updateDocument(this.storage, keys.people, (d) => peopleDoc.parse(d), emptyDoc, change);
  }
}
