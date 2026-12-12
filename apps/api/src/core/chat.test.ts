import {
  AiError,
  devStubAuth,
  MemoryStorage,
  type AiAdapter,
  type AiRequest,
  type AiResponse,
} from '@planner/adapters';
import {
  customerPortalPlan,
  type ApplyResult,
  type ChatEvent,
  type HistoryLine,
} from '@planner/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { fixedClock, type Clock } from '../clock.js';
import { parseConfig } from '../config.js';
import { runApi } from '../host/protocol.js';
import { chatTools } from './chat.js';
import { createApi, type Api } from './handler.js';

const MONDAY = '2026-12-07';
let api: Api;
let storage: MemoryStorage;
let projectId: string;
let now: Clock;
let turns: Partial<AiResponse>[];
let asked: AiRequest[];

/** Plays the scripted turns, so the loop is tested without a provider. */
const ai: AiAdapter = {
  async chat(request, onText) {
    asked.push(structuredClone({ ...request, signal: undefined }));
    const next = turns.shift();
    if (!next) throw new AiError('The AI service could not answer.');
    if (next.text) onText(next.text);
    return { text: '', toolCalls: [], stop: next.toolCalls ? 'tool_use' : 'done', ...next };
  },
};
const call = (name: string, input: unknown = {}) => ({
  toolCalls: [{ id: `${name}-${Math.random()}`, name, input }],
});

const as = (alias: string) => ({ alias, name: alias, email: `${alias}@example.test`, groups: [] });
const http = (alias: string, method: string, path: string, body?: unknown, headers = {}) =>
  api.handle({ method, path, user: as(alias), body, headers });
const etagOf = async () =>
  (await http('avery', 'GET', `/projects/${projectId}`)).headers.etag!.replace(/"/g, '');
const project = async () =>
  (
    (await http('avery', 'GET', `/projects/${projectId}`)).body as {
      project: { revision: number; description: string; tasks: { code: string; status: string }[] };
    }
  ).project;

async function say(alias: string, text: string): Promise<ChatEvent[]> {
  const res = await http(alias, 'POST', '/chat', { messages: [{ role: 'user', text }] });
  expect(res.status).toBe(200);
  const events: ChatEvent[] = [];
  await res.stream!((e) => events.push(e));
  return events;
}
async function propose(alias: string, mutation: Record<string, unknown>) {
  turns = [call('propose_change', { mutation }), { text: 'Have a look.' }];
  const found = (await say(alias, 'please')).find((e) => e.type === 'proposal');
  if (found?.type !== 'proposal') throw new Error('No proposal');
  return found.proposal;
}
const apply = async (alias: string, id: string) =>
  (await http(alias, 'POST', `/previews/${id}/apply`)).body as ApplyResult;
const done = () => ({ tool: 'update_task', projectId, task: 'CP-1.01', status: 'Done' });
const addTimeOff = async (alias: string, from: string, to: string) => {
  const res = await http(alias, 'POST', '/calendar/time-off', {
    alias,
    type: 'PTO',
    from,
    to,
    countsAsUnavailable: true,
  });
  expect([res.status, res.body]).toMatchObject([201, {}]);
};

function build(maxToolCalls = 10, adapter: AiAdapter = ai) {
  const config = parseConfig({
    ...example,
    ai: { adapter: 'anthropic', maxToolCalls },
    features: { mcp: false, chatbot: true },
  });
  return createApi({
    config,
    storage,
    clock: { today: () => now.today(), now: () => now.now() },
    auth: devStubAuth(async () => ({ name: 'x', email: 'x@example.test' }), 'test'),
    ai: adapter,
  });
}

beforeEach(async () => {
  storage = new MemoryStorage();
  now = fixedClock(MONDAY);
  turns = [];
  asked = [];
  api = build();
  const created = await http('avery', 'POST', '/projects', {
    name: 'Customer Portal',
    startDate: MONDAY,
  });
  projectId = (created.body as { project: { id: string } }).project.id;
  await http('avery', 'PUT', `/projects/${projectId}`, customerPortalPlan(MONDAY), {
    'if-match': created.headers.etag!.replace(/"/g, ''),
  });
  await http(
    'avery',
    'PUT',
    `/projects/${projectId}/sharing`,
    { isPrivate: true, editors: ['blake'], viewers: ['dana'] },
    { 'if-match': await etagOf() },
  );
});

describe('the chat loop', () => {
  it('offers no write tools', () => {
    const tools = chatTools({ handle: api.handle, authenticate: api.authenticate }, as('avery'));
    expect(tools.map((t) => t.kind)).not.toContain('write');
    expect(tools.map((t) => t.name).sort()).toEqual([
      'get_milestones',
      'get_project_summary',
      'get_raid',
      'get_resources',
      'get_task',
      'get_weekly_status',
      'get_work_plan',
      'list_projects',
      'propose_change',
      'whats_changed',
    ]);
  });

  it('runs tools as the signed-in user and streams the answer', async () => {
    turns = [call('list_projects'), { text: 'None that you can see.' }];
    const events = await say('casey', 'what projects are there?');
    expect(events).toEqual([
      { type: 'tool', name: 'list_projects' },
      { type: 'text', text: '\n' },
      { type: 'text', text: 'None that you can see.' },
      { type: 'done' },
    ]);
    expect(asked[1]!.messages.at(-1)).toMatchObject({ role: 'tool', results: [{ content: '[]' }] });
  });

  it('tells the model when a tool is unknown or its arguments are wrong, and writes nothing', async () => {
    const before = (await project()).revision;
    turns = [call('update_task', done()), call('get_task', {}), { text: 'ok' }];
    await say('avery', 'hi');
    expect(asked[1]!.messages.at(-1)).toMatchObject({ results: [{ isError: true }] });
    expect(asked[2]!.messages.at(-1)).toMatchObject({ results: [{ isError: true }] });
    expect((await project()).revision).toBe(before);
  });

  it('stops running tools at ai.maxToolCalls', async () => {
    api = build(1);
    turns = [call('list_projects'), call('list_projects'), { text: 'That is all.' }];
    const events = await say('avery', 'hi');
    expect(events.filter((e) => e.type === 'tool')).toHaveLength(1);
    expect(asked[1]!.allowTools).toBe(false);
    expect(asked[2]!.messages.at(-1)).toMatchObject({ results: [{ isError: true }] });
  });

  it('reports a provider failure in the reply', async () => {
    const events = await say('avery', 'hi');
    expect(events).toEqual([
      { type: 'error', message: 'The AI service could not answer.' },
      { type: 'done' },
    ]);
  });

  it('needs a signed-in person, and is absent when the chatbot is off', async () => {
    const body = { messages: [{ role: 'user', text: 'hi' }] };
    expect(
      (await api.handle({ method: 'POST', path: '/chat', user: null, body, headers: {} })).status,
    ).toBe(401);
    api = createApi({
      config: parseConfig(example),
      storage,
      clock: now,
      auth: devStubAuth(async () => null, 'test'),
    });
    expect((await http('avery', 'POST', '/chat', body)).status).toBe(404);
  });

  it('sends the reply live, or in one piece to hosts that cannot', async () => {
    const request = {
      method: 'POST',
      path: '/api/chat',
      headers: { authorization: 'Bearer dev:avery' },
      body: JSON.stringify({ messages: [{ role: 'user', text: 'hi' }] }),
    };
    turns = [{ text: 'Hello' }];
    const whole = await runApi(api, request);
    expect(whole.headers['content-type']).toBe('application/x-ndjson');
    expect(whole.body).toBe('{"type":"text","text":"Hello"}\n{"type":"done"}\n');
    turns = [{ text: 'Hello' }];
    const live = await runApi(api, request, { live: true });
    const chunks: string[] = [];
    await live.stream!((c) => chunks.push(c));
    expect(chunks).toHaveLength(2);
  });
});

describe('Apply', () => {
  it('changes nothing until clicked, then saves it once, tagged as the chatbot', async () => {
    const before = (await project()).revision;
    const p = await propose('blake', done());
    expect(p.outcome.moved.length).toBeGreaterThan(0);
    expect((await project()).revision).toBe(before);

    expect(await apply('blake', p.id)).toMatchObject({ applied: true });
    expect((await project()).revision).toBe(before + 1);
    const history = (await http('avery', 'GET', `/projects/${projectId}/history`)).body as {
      history: HistoryLine[];
    };
    expect(history.history.at(-1)).toMatchObject({ via: 'chatbot', by: 'blake' });
    expect(await apply('blake', p.id)).toMatchObject({ applied: false, preview: null });
    expect((await project()).revision).toBe(before + 1);
  });

  it('is only for the person it was shown to, and never for a tool call', async () => {
    const p = await propose('blake', done());
    expect((await http('avery', 'POST', `/previews/${p.id}/apply`)).status).toBe(404);
    const viaTool = await api.handle({
      method: 'POST',
      path: `/previews/${p.id}/apply`,
      user: as('blake'),
      headers: {},
      via: 'chatbot',
    });
    expect(viaTool.status).toBe(404);
  });

  it('after someone else edits the plan, changes nothing and shows a new preview', async () => {
    const p = await propose('blake', done());
    await http(
      'avery',
      'PUT',
      `/projects/${projectId}`,
      { description: 'Edited' },
      { 'if-match': await etagOf() },
    );
    const result = await apply('blake', p.id);
    expect(result).toMatchObject({
      applied: false,
      preview: { id: expect.not.stringMatching(p.id) },
    });
    expect((await project()).tasks.find((t) => t.code === 'CP-1.01')!.status).not.toBe('Done');
    if (result.applied) throw new Error('unreachable');
    expect(await apply('blake', result.preview!.id)).toMatchObject({ applied: true });
  });

  it('goes through after time off that moves nothing', async () => {
    const p = await propose('blake', done());
    await addTimeOff('dana', '2027-09-06', '2027-09-07');
    expect(await apply('blake', p.id)).toMatchObject({ applied: true });
  });

  it('asks again after time off that moves the previewed dates', async () => {
    const p = await propose('blake', done());
    expect(p.outcome.moved.length).toBeGreaterThan(0);
    for (const who of ['avery', 'blake', 'casey', 'dana'])
      await addTimeOff(who, '2026-12-07', '2027-01-15');
    expect(await apply('blake', p.id)).toMatchObject({
      applied: false,
      preview: expect.anything(),
    });
  });

  it('asks again for a time-off preview when an affected plan moves the dates', async () => {
    const p = await propose('blake', {
      tool: 'add_time_off',
      type: 'PTO',
      from: '2026-12-08',
      to: '2026-12-22',
    });
    expect(p.outcome.moved.length).toBeGreaterThan(0);
    await http('avery', 'POST', '/mutations', { mutation: done() });
    expect(await apply('blake', p.id)).toMatchObject({
      applied: false,
      preview: expect.anything(),
    });
  });

  it('applies a change that creates something new', async () => {
    const p = await propose('blake', {
      tool: 'add_task',
      projectId,
      name: 'Write the FAQ',
      loe: 2,
    });
    expect(await apply('blake', p.id)).toMatchObject({ applied: true });
  });

  it('asks again once the 15 minutes are up', async () => {
    const p = await propose('blake', done());
    const later = fixedClock(MONDAY);
    now = { today: () => later.today(), now: () => '2026-12-07T23:59:00Z' };
    expect(await apply('blake', p.id)).toMatchObject({
      applied: false,
      preview: expect.anything(),
    });
  });

  it('gives the reason when permission has been taken away', async () => {
    const p = await propose('blake', done());
    await http(
      'avery',
      'PUT',
      `/projects/${projectId}/sharing`,
      { isPrivate: true, editors: [], viewers: ['blake'] },
      { 'if-match': await etagOf() },
    );
    expect(await apply('blake', p.id)).toMatchObject({ applied: false, preview: null });
  });
});

describe('a provider that runs the tool loop itself', () => {
  const runner = (steps: { name: string; input: unknown }[]): AiAdapter => ({
    chat: ai.chat,
    async run(request, runTool, onText) {
      const results: string[] = [];
      for (const s of steps) results.push((await runTool(s.name, s.input)).content);
      onText(`Saw ${results.length} results. `);
      expect(request.tools.map((t) => t.name)).not.toContain('update_task');
      return { stop: 'done' };
    },
  });

  it('still shows a proposal for approval, and still applies nothing by itself', async () => {
    api = build(10, runner([{ name: 'propose_change', input: { mutation: done() } }]));
    const events = await say('avery', 'mark it done');
    expect(events.map((e) => e.type)).toEqual(['tool', 'proposal', 'text', 'done']);
    expect((await project()).tasks.find((t) => t.code === 'CP-1.01')?.status).not.toBe('Done');
  });

  it('holds it to the tool-call limit', async () => {
    const calls = Array.from({ length: 3 }, () => ({ name: 'list_projects', input: {} }));
    let last = '';
    api = build(2, {
      chat: ai.chat,
      async run(_request, runTool) {
        for (const c of calls) last = (await runTool(c.name, c.input)).content;
        return { stop: 'done' };
      },
    });
    await say('avery', 'look around');
    expect(last).toContain('limit');
  });
});
