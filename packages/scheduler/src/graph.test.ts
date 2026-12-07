import { describe, expect, it } from 'vitest';
import { CycleError, topologicalOrder } from './graph.js';

const n = (id: string, ...predecessorIds: string[]) => ({
  id,
  code: id.toUpperCase(),
  predecessorIds,
});

describe('topologicalOrder', () => {
  it('puts predecessors first and otherwise keeps the original order', () => {
    expect(topologicalOrder([n('c', 'b'), n('b', 'a'), n('a'), n('d')])).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('ignores predecessors that do not exist', () => {
    expect(topologicalOrder([n('a', 'ghost')])).toEqual(['a']);
  });

  it('names the tasks in a loop', () => {
    expect(() => topologicalOrder([n('a', 'c'), n('b', 'a'), n('c', 'b')])).toThrow(CycleError);
    try {
      topologicalOrder([n('x'), n('a', 'c'), n('b', 'a'), n('c', 'b')]);
    } catch (e) {
      expect((e as CycleError).message).toBe('Tasks depend on each other in a loop: A → C → B → A');
    }
  });

  it('treats a task that depends on itself as a loop', () => {
    expect(() => topologicalOrder([n('a', 'a')])).toThrow(/A → A/);
  });
});
