import { beforeEach, describe, expect, it } from 'vitest';
import { testProject } from './testProject';
import { usePlanDraft } from './usePlanDraft';

const base = () => ({ project: testProject(), etag: 'e1' });
const rename = (name: string) => (p: ReturnType<typeof testProject>) => ({ ...p, name });
const state = () => usePlanDraft.getState();

beforeEach(() => state().discard());

describe('the edit buffer', () => {
  it('starts from the saved plan and remembers the ETag it started from', () => {
    state().edit('p1', base(), rename('A'));
    expect(state().draft?.name).toBe('A');
    expect(state().baseEtag).toBe('e1');
    // A later refetch brings a newer ETag, but the draft still saves against the one it began with.
    state().edit('p1', { project: testProject(), etag: 'e9' }, rename('B'));
    expect(state().draft?.name).toBe('B');
    expect(state().baseEtag).toBe('e1');
  });

  it('ignores a change that changes nothing', () => {
    const before = state().version;
    state().edit('p1', base(), (p) => p);
    expect(state().draft).toBeNull();
    expect(state().version).toBe(before);
  });

  it('clears the draft when a save covers every edit', () => {
    state().edit('p1', base(), rename('A'));
    const sent = state().draft!;
    state().saved(state().version, sent, { ...sent, revision: 2 }, 'e2');
    expect(state().draft).toBeNull();
  });

  it('keeps edits made during a save, on top of the new ETag', () => {
    state().edit('p1', base(), rename('A'));
    const sent = state().draft!;
    const sentVersion = state().version;
    state().edit('p1', base(), rename('AB'));
    state().saved(sentVersion, sent, { ...sent, revision: 2 }, 'e2');
    expect(state().draft?.name).toBe('AB');
    expect(state().draft?.revision).toBe(2);
    expect(state().baseEtag).toBe('e2');
  });

  it('stays in conflict until discarded, even if the person keeps typing', () => {
    state().edit('p1', base(), rename('A'));
    state().fail('conflict');
    state().edit('p1', base(), rename('AB'));
    expect(state().error).toBe('conflict');
    state().discard();
    expect(state().error).toBeNull();
    expect(state().draft).toBeNull();
  });

  it('clears a failed save when the person edits again', () => {
    state().edit('p1', base(), rename('A'));
    state().fail('failed');
    state().edit('p1', base(), rename('AB'));
    expect(state().error).toBeNull();
  });
});
