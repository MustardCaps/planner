import { canChangeSharing } from '@planner/permissions';
import type { ProjectCard as Card } from '@planner/schema';
import { Link } from 'react-router-dom';
import type { Me } from '@/api/me';
import { forecastText, varianceText } from '@/features/projects/forecastText';
import { HealthBadge } from '@/features/projects/HealthBadge';
import { ProgressBar } from '@/features/projects/ProgressBar';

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
  const variance = varianceText(card.varianceWd, card.launchForecast?.kind);
  return (
    <li className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <h2 className="flex items-center gap-2 font-medium">
          <Link to={`/projects/${card.id}/work-plan`} className="hover:underline">
            {card.name}
          </Link>
          {card.isPrivate && (
            <span role="img" aria-label="Private project" title="Private">
              🔒
            </span>
          )}
        </h2>
        <div className="mt-1">
          <HealthBadge health={card.health} reason={card.healthReason} />
        </div>
        <ProgressBar percent={card.percentComplete} />
        <p className="mt-2 text-sm text-slate-700">{forecastText(card)}</p>
        {variance && <p className="mt-1 text-sm text-slate-700">{variance} vs baseline</p>}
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
