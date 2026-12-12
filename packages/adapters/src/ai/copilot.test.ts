import { describe, expect, it } from 'vitest';
import { fakeCopilotSdk, type CopilotSeen, type CopilotStep } from '../fakes/copilot.js';
import { copilotAi } from './copilot.js';
import { AiError, type AiRunRequest } from './types.js';

const make = (steps: CopilotStep[], seen: CopilotSeen = {}, env = { COPILOT_GITHUB_TOKEN: 't' }) =>
  copilotAi({}, env, async () => fakeCopilotSdk(() => steps.shift() ?? { fail: 'no more' }, seen));

const request: AiRunRequest = {
  system: 'Be brief.',
  messages: [
    { role: 'user', text: 'Hi' },
    { role: 'assistant', text: 'Hello' },
    { role: 'user', text: 'Who is out?' },
  ],
  tools: [{ name: 'look_up', description: 'Looks up', inputSchema: { type: 'object' } }],
};

describe('copilot ai adapter', () => {
  it('streams the reply, and runs tools through the app', async () => {
    const seen: string[] = [];
    const ran: string[] = [];
    const res = await make([{ tool: 'look_up', input: { id: 'a' }, then: 'Dana.' }]).run!(
      request,
      async (name, input) => {
        ran.push(`${name}:${JSON.stringify(input)}`);
        return { content: 'x', isError: false };
      },
      (t) => seen.push(t),
    );
    expect(res.stop).toBe('done');
    expect(ran).toEqual(['look_up:{"id":"a"}']);
    expect(seen.join('')).toBe('Dana.');
  });

  it('turns a provider failure into an AiError', async () => {
    await expect(
      make([{ fail: 'boom' }]).run!(
        request,
        async () => ({ content: '', isError: false }),
        () => {},
      ),
    ).rejects.toBeInstanceOf(AiError);
  });

  it('keeps Copilot to Planner’s own tools', async () => {
    const seen: CopilotSeen = {};
    await make([{ text: 'ok' }], seen).run!(
      request,
      async () => ({ content: '', isError: false }),
      () => {},
    );
    expect(seen.client).toMatchObject({ mode: 'empty', github: { token: 't' } });
    expect(seen.session!.tools.availableTools.items).toEqual(['custom:*']);
    expect(seen.session!.tools.excludedTools.items).toEqual(['builtin:*', 'mcp:*']);
    const { onRequest } = seen.session!.permissions;
    expect(onRequest({ kind: 'custom-tool' }, {})).toEqual({ kind: 'approve-once' });
    for (const kind of ['shell', 'write', 'read', 'mcp', 'url'])
      expect(onRequest({ kind }, {})).toMatchObject({ kind: 'reject' });
    expect(seen.session!.systemMessage.content).toContain('Person: Hi\nYou: Hello');
    expect(seen.session!.systemMessage.content).not.toContain('Who is out');
  });

  it('says which environment variable is missing', () => {
    expect(() => copilotAi({}, {})).toThrow('COPILOT_GITHUB_TOKEN');
  });
});
