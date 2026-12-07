import { canChangeSharing } from '@planner/permissions';
import type { ProjectCard as Card } from '@planner/schema';
import { Link } from 'react-router-dom';
import type { Me } from '@/api/me';

interface Props {
  card: Card;
  me: Me;
  onShare: (id: string) => void;
}

export function ProjectCard({ card, me, onShare }: Props) {
  const canShare = canChangeSharing(me, {
    ownerAlias: card.ownerAlias,
    isPrivate: card.isPrivate,
    editors: [],
    viewers: [],
  });
  return (
    <li className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <h2 className="flex items-center gap-2 font-medium">
          <Link to={`/projects/${card.id}/summary`} className="hover:underline">
            {card.name}
          </Link>
          {card.isPrivate && (
            <span role="img" aria-label="Private project" title="Private">
              🔒
            </span>
          )}
        </h2>
        <p className="mt-1 text-sm text-slate-600">Owner: {card.ownerAlias}</p>
        <p className="mt-1 text-xs text-slate-500">
          {card.isPrivate ? 'Private' : 'Visible to everyone'}
        </p>
      </div>
      {canShare && (
        <button
          type="button"
          onClick={() => onShare(card.id)}
          className="mt-4 self-start text-sm text-accent underline"
        >
          Sharing
        </button>
      )}
    </li>
  );
}
