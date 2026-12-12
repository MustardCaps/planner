import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fakeOpenai } from '../fakes/openai.js';
import { aiContract, type Scripted } from './ai.contract.js';
import { openaiAi } from './openai.js';

let script: Scripted[] = [];
const sent: Record<string, unknown>[] = [];
let fake: Awaited<ReturnType<typeof fakeOpenai>>;

beforeAll(async () => {
  fake = await fakeOpenai((body) => {
    sent.push(body);
    return script.shift() ?? { fail: 400 };
  });
});
afterAll(() => fake.close());

const make = (steps: Scripted[], options: Record<string, unknown> = {}) => {
  script = [...steps];
  sent.length = 0;
  return openaiAi({ baseUrl: fake.url, ...options }, { OPENAI_API_KEY: 'test-key' });
};

aiContract('openai', make);

describe('openai ai adapter', () => {
  const hi = {
    system: 's',
    messages: [{ role: 'user' as const, text: 'Hi' }],
    tools: [{ name: 't', description: 'd', inputSchema: { type: 'object' } }],
    allowTools: false,
  };

  it('uses the configured model, and switches tools off when the limit is reached', async () => {
    await make([{ text: 'a' }], { model: 'gpt-x' }).chat(hi, () => {});
    expect(sent[0]).toMatchObject({ model: 'gpt-x', tool_choice: 'none', stream: true });
  });

  it('talks to Azure by deployment, with the Azure key', async () => {
    script = [{ text: 'a' }];
    sent.length = 0;
    const azure = openaiAi(
      { model: 'my-deployment', azure: { endpoint: fake.url } },
      { AZURE_OPENAI_API_KEY: 'azure-key' },
    );
    await azure.chat(hi, () => {});
    expect(String(sent[0]!.path)).toContain('/deployments/my-deployment/chat/completions');
  });

  it('says which environment variable is missing', () => {
    expect(() => openaiAi({}, {})).toThrow('OPENAI_API_KEY');
    expect(() => openaiAi({ azure: { endpoint: fake.url } }, {})).toThrow('AZURE_OPENAI_API_KEY');
  });
});
