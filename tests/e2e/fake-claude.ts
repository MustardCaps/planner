/**
 * A stand-in for Claude in the browser test: it proposes adding a risk to the open project, then
 * says so. The real adapter talks to it, so no key and no internet are needed.
 */
import { fakeAnthropic } from '../../packages/adapters/src/fakes/anthropic.js';

await fakeAnthropic((body) => {
  const { messages, system } = body as { messages: { content: unknown }[]; system: string };
  const last = messages.at(-1)!.content;
  if (Array.isArray(last)) return { text: 'Here is the change. Click Apply if it looks right.' };
  const projectId = /project with id "([^"]+)"/.exec(system)?.[1] ?? '';
  return {
    tool: {
      name: 'propose_change',
      input: {
        mutation: {
          tool: 'add_raid_item',
          projectId,
          category: 'risk-issue',
          type: 'Risk',
          description: 'The vendor may ship late',
        },
      },
    },
  };
}, 8091);
console.log('Stand-in for Claude on http://localhost:8091');
