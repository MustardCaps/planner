import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Scripted } from '../ai/ai.contract.js';

/** The events Claude's streaming Messages API sends for one scripted turn. */
export function claudeEvents(step: Exclude<Scripted, { fail: number }>, n: number): string {
  const message = {
    id: `msg_${n}`,
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [],
    stop_reason: null,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  };
  const events: Record<string, unknown>[] = [{ type: 'message_start', message }];
  let stop = 'end_turn';
  const block = (content_block: unknown, delta: unknown) =>
    events.push(
      { type: 'content_block_start', index: 0, content_block },
      { type: 'content_block_delta', index: 0, delta },
      { type: 'content_block_stop', index: 0 },
    );
  if ('text' in step) block({ type: 'text', text: '' }, { type: 'text_delta', text: step.text });
  else if ('tool' in step) {
    stop = 'tool_use';
    block(
      { type: 'tool_use', id: `toolu_${n}`, name: step.tool.name, input: {} },
      { type: 'input_json_delta', partial_json: JSON.stringify(step.tool.input) },
    );
  } else stop = 'refusal';
  events.push(
    { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 1 } },
    { type: 'message_stop' },
  );
  return events.map((e) => `event: ${String(e.type)}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/**
 * A stand-in for Claude's API on localhost. `next` is given each request body and says what to
 * reply, so tests and the browser test run the real adapter without a key or the internet.
 */
export async function fakeAnthropic(next: (body: Record<string, unknown>) => Scripted, port = 0) {
  let n = 0;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    if (req.method !== 'POST') return void res.writeHead(200).end('ok');
    const step = next(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if ('fail' in step) {
      res.writeHead(step.fail, { 'content-type': 'application/json' });
      return void res.end(
        '{"type":"error","error":{"type":"invalid_request_error","message":"scripted"}}',
      );
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(claudeEvents(step, ++n));
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>((resolve) => void server.close(() => resolve())),
  };
}
