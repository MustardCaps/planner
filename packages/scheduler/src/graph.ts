export class CycleError extends Error {
  constructor(readonly path: string[]) {
    super(`Tasks depend on each other in a loop: ${path.join(' → ')}`);
    this.name = 'CycleError';
  }
}

interface Node {
  id: string;
  code: string;
  predecessorIds: readonly string[];
}

/**
 * Task ids so every task comes after its predecessors. Ties keep the original order, so the result
 * is deterministic. Predecessors that don't exist are ignored. Throws CycleError naming the loop.
 */
export function topologicalOrder(nodes: readonly Node[]): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const state = new Map<string, 'visiting' | 'done'>();
  const order: string[] = [];
  const stack: string[] = [];

  const visit = (n: Node): void => {
    const s = state.get(n.id);
    if (s === 'done') return;
    if (s === 'visiting') {
      const loop = stack.slice(stack.indexOf(n.id)).map((id) => byId.get(id)!.code);
      throw new CycleError([...loop, n.code]);
    }
    state.set(n.id, 'visiting');
    stack.push(n.id);
    for (const p of n.predecessorIds) {
      const pred = byId.get(p);
      if (pred) visit(pred);
    }
    stack.pop();
    state.set(n.id, 'done');
    order.push(n.id);
  };

  for (const n of nodes) visit(n);
  return order;
}
