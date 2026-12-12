import type { ChatInput } from '@planner/schema';
import type { Message, ProposalItem } from './chatStore';

const OUTCOME: Record<ProposalItem['state'], string> = {
  open: 'not applied yet',
  applying: 'being applied',
  applied: 'applied',
  cancelled: 'cancelled by the person',
  replaced: 'not applied: it was out of date',
};

/** What is sent back to the server: the words, plus what became of each proposed change. */
export function historyOf(messages: Message[]): ChatInput['messages'] {
  const sent = messages.flatMap((m) => {
    const notes = m.proposals.map(
      (p) => `[Proposed change "${p.proposal.outcome.summary}": ${OUTCOME[p.state]}]`,
    );
    const text = [m.text.trim(), ...notes].filter(Boolean).join('\n').slice(0, 20000);
    return text ? [{ role: m.role, text }] : [];
  });
  const recent = sent.slice(-40);
  // A conversation has to start with the person.
  return recent.slice(recent.findIndex((m) => m.role === 'user'));
}
