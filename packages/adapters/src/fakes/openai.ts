import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Scripted } from '../ai/ai.contract.js';

/** The chunks OpenAI's streaming chat API sends for one scripted turn. */
export function openaiChunks(step: Exclude<Scripted, { fail: number }>, n: number): string {
  const chunk = (delta: Record<string, unknown>, finish: string | null = null) =>
    `data: ${JSON.stringify({
      id: `chatcmpl_${n}`,
      object: 'chat.completion.chunk',
      created: 0,
      model: 'gpt-5',
      choices: [{ index: 0, delta, finish_reason: finish }],
    })}\n\n`;
  let out = chunk({ role: 'assistant' });
  if ('text' in step) out += chunk({ content: step.text }) + chunk({}, 'stop');
  else if ('tool' in step) {
    const args = JSON.stringify(step.tool.input);
    const half = Math.ceil(args.length / 2);
    const call = (a: string, first: boolean) => ({
      tool_calls: [
        {
          index: 0,
          ...(first
            ? {
                id: `call_${n}`,
                type: 'function',
                function: { name: step.tool.name, arguments: a },
              }
            : { function: { arguments: a } }),
        },
      ],
    });
    out += chunk(call(args.slice(0, half), true)) + chunk(call(args.slice(half), false));
    out += chunk({}, 'tool_calls');
  } else out += chunk({ refusal: 'I cannot help with that.' }) + chunk({}, 'stop');
  return `${out}data: [DONE]\n\n`;
}

/** A stand-in for OpenAI's chat API on localhost, like `fakeAnthropic`. */
export async function fakeOpenai(next: (body: Record<string, unknown>) => Scripted, port = 0) {
  let n = 0;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    if (req.method !== 'POST') return void res.writeHead(200).end('ok');
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
    // Azure puts the deployment in the path instead of the body.
    const step = next({ ...body, path: req.url });
    if ('fail' in step) {
      res.writeHead(step.fail, { 'content-type': 'application/json' });
      return void res.end('{"error":{"message":"scripted","type":"invalid_request_error"}}');
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(openaiChunks(step, ++n));
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>((resolve) => void server.close(() => resolve())),
  };
}
