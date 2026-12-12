import type { Message } from './chatStore';
import { ProposalCard } from './ProposalCard';

interface Props {
  index: number;
  message: Message;
  /** The reply is still being written. */
  pending: boolean;
}

export function ChatMessage({ index, message, pending }: Props) {
  const mine = message.role === 'user';
  return (
    <li className={mine ? 'ml-8 rounded bg-slate-100 p-2' : 'mr-2'}>
      <span className="sr-only">{mine ? 'You: ' : 'Assistant: '}</span>
      <p className="whitespace-pre-wrap break-words text-sm">
        {message.text.trim() || (pending ? 'Thinking…' : '')}
      </p>
      {message.proposals.map((item) => (
        <ProposalCard key={item.proposal.id} index={index} item={item} />
      ))}
      {message.error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {message.error}
        </p>
      )}
    </li>
  );
}
