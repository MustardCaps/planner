import { changeLines } from './changeLines';
import type { ProposalItem } from './chatStore';
import { useProposal } from './useProposal';

const DONE = { applied: 'Applied', cancelled: 'Cancelled', replaced: 'Out of date' } as const;

export function ProposalCard({ index, item }: { index: number; item: ProposalItem }) {
  const { proposal, state, note } = item;
  const { apply, cancel } = useProposal(index, proposal.id);
  return (
    <section
      aria-label={`Proposed change: ${proposal.outcome.summary}`}
      className="mt-2 rounded border border-slate-300 bg-white p-3 text-sm"
    >
      <p className="font-semibold">{proposal.outcome.summary}</p>
      <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-slate-700">
        {changeLines(proposal.outcome).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      {proposal.outcome.warnings.map((w) => (
        <p key={w} className="mt-1 text-amber-700">
          {w}
        </p>
      ))}
      {note && (
        <p role="status" className="mt-2 text-amber-700">
          {note}
        </p>
      )}
      {state === 'open' || state === 'applying' ? (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={apply}
            disabled={state === 'applying'}
            className="rounded bg-accent px-3 py-1 text-white disabled:opacity-60"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={state === 'applying'}
            className="rounded border border-slate-300 px-3 py-1"
          >
            Cancel
          </button>
        </div>
      ) : (
        <p role="status" className="mt-2 font-medium text-slate-600">
          {DONE[state]}
        </p>
      )}
    </section>
  );
}
