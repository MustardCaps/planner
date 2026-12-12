import { describe, expect, it } from 'vitest';
import { AiError, type AiAdapter, type AiTool } from './types.js';

/** What the stand-in provider should do next: say something, ask for a tool, decline or fail. */
export type Scripted =
  | { text: string }
  | { tool: { name: string; input: Record<string, unknown> } }
  | { refusal: true }
  | { fail: number };

const lookUp: AiTool = {
  name: 'look_up',
  description: 'Looks something up',
  inputSchema: { type: 'object', properties: { id: { type: 'string' } } },
};

/** Every ai adapter must pass this. `make` returns the adapter over a provider that follows `script`. */
export function aiContract(name: string, make: (script: Scripted[]) => AiAdapter): void {
  const ask = (adapter: AiAdapter, seen: string[] = []) =>
    adapter.chat(
      {
        system: 'Be brief.',
        messages: [{ role: 'user', text: 'Hi' }],
        tools: [lookUp],
        allowTools: true,
      },
      (t) => seen.push(t),
    );

  describe(`ai contract: ${name}`, () => {
    it('streams a reply and reports it whole', async () => {
      const seen: string[] = [];
      const res = await ask(make([{ text: 'Hello there' }]), seen);
      expect(res).toMatchObject({ stop: 'done', text: 'Hello there', toolCalls: [] });
      expect(seen.join('')).toBe('Hello there');
    });

    it('returns tool calls, and accepts their results on the next turn', async () => {
      const adapter = make([{ tool: { name: 'look_up', input: { id: 'a' } } }, { text: 'Found' }]);
      const first = await ask(adapter);
      expect(first.stop).toBe('tool_use');
      expect(first.toolCalls).toEqual([
        { id: expect.any(String), name: 'look_up', input: { id: 'a' } },
      ]);
      const second = await adapter.chat(
        {
          system: 'Be brief.',
          messages: [
            { role: 'user', text: 'Hi' },
            { role: 'assistant', ...first },
            {
              role: 'tool',
              results: [{ id: first.toolCalls[0]!.id, content: 'a thing', isError: false }],
            },
          ],
          tools: [lookUp],
          allowTools: false,
        },
        () => {},
      );
      expect(second).toMatchObject({ stop: 'done', text: 'Found' });
    });

    it('reports a refusal', async () => {
      expect((await ask(make([{ refusal: true }]))).stop).toBe('refusal');
    });

    it('turns a provider failure into an AiError', async () => {
      await expect(ask(make([{ fail: 400 }]))).rejects.toBeInstanceOf(AiError);
    });
  });
}
