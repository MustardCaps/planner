import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fakeAnthropic } from '../fakes/anthropic.js';
import { aiContract, type Scripted } from './ai.contract.js';
import { anthropicAi } from './anthropic.js';

let script: Scripted[] = [];
const sent: Record<string, unknown>[] = [];
let fake: Awaited<ReturnType<typeof fakeAnthropic>>;

beforeAll(async () => {
  fake = await fakeAnthropic((body) => {
    sent.push(body);
    return script.shift() ?? { fail: 400 };
  });
});
afterAll(() => fake.close());

const make = (steps: Scripted[], options: Record<string, unknown> = {}) => {
  script = [...steps];
  sent.length = 0;
  return anthropicAi({ baseUrl: fake.url, ...options }, { ANTHROPIC_API_KEY: 'test-key' });
};

aiContract('anthropic', make);

describe('anthropic ai adapter', () => {
  const hi = {
    system: 's',
    messages: [{ role: 'user' as const, text: 'Hi' }],
    tools: [],
    allowTools: false,
  };

  it('uses the configured model, and asks for a fallback only where the model has one', async () => {
    await make([{ text: 'a' }]).chat(hi, () => {});
    expect(sent[0]).toMatchObject({
      model: 'claude-opus-5-5',
      fallbacks: 'default',
      tool_choice: { type: 'none' },
    });
    await make([{ text: 'a' }], { model: 'claude-haiku-5-5' }).chat(hi, () => {});
    expect(sent[0]).toMatchObject({ model: 'claude-haiku-5-5' });
    expect(sent[0]).not.toHaveProperty('fallbacks');
  });

  it('says which environment variable is missing', () => {
    expect(() => anthropicAi({}, {})).toThrow('ANTHROPIC_API_KEY');
  });
});
