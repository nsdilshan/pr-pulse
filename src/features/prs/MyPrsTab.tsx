import { useState } from 'react';
import { filterMyPrs } from '@/lib/format';
import { PrCard } from './PrCard';
import type { PrItem } from '@/types/pr';

interface MyPrsTabProps {
  prs: PrItem[];
  hideDrafts?: boolean;
}

type MyFilter = 'all' | 'failing' | 'ready' | 'to-review' | 'drafts';

const FILTERS: { id: MyFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'to-review', label: 'To Review' },
  { id: 'failing', label: 'Failing' },
  { id: 'ready', label: 'Ready' },
  { id: 'drafts', label: 'Drafts' },
];

export function MyPrsTab({ prs, hideDrafts = false }: MyPrsTabProps) {
  const [filter, setFilter] = useState<MyFilter>('all');
  const activeFilter = hideDrafts && filter === 'drafts' ? 'all' : filter;
  const visiblePrs = hideDrafts ? prs.filter((pr) => !pr.isDraft) : prs;
  const availableFilters = hideDrafts ? FILTERS.filter((f) => f.id !== 'drafts') : FILTERS;
  const myAuthored = filterMyPrs(visiblePrs, activeFilter);
  const myReviews = visiblePrs.filter((pr) => pr.categories.includes('review_requested'));

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {availableFilters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              activeFilter === f.id
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'bg-slate-800/70 text-slate-400 border border-slate-700/60 hover:text-slate-200'
            }`}
          >
            {f.label}
            {f.id === 'to-review' && myReviews.length > 0 && ` (${myReviews.length})`}
          </button>
        ))}
      </div>

      {activeFilter === 'all' ? (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                My Open PRs
              </span>
              <span className="text-[10px] text-slate-500">{myAuthored.length} items</span>
            </div>
            {myAuthored.length === 0 ? (
              <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 py-5 text-center text-xs text-slate-400">
                You have no open pull requests.
              </div>
            ) : (
              <div className="space-y-2">
                {myAuthored.map((pr) => (
                  <PrCard key={pr.id} pr={pr} />
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Requested My Review
              </span>
              <span className="text-[10px] text-slate-500">{myReviews.length} items</span>
            </div>
            {myReviews.length === 0 ? (
              <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 py-5 text-center text-xs text-slate-400">
                No PRs have directly requested your review.
              </div>
            ) : (
              <div className="space-y-2">
                {myReviews.map((pr) => (
                  <PrCard key={pr.id} pr={pr} />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : myAuthored.length === 0 ? (
        <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 py-8 text-center text-xs text-slate-400">
          No pull requests match this filter.
        </div>
      ) : (
        <div className="space-y-2">
          {myAuthored.map((pr) => (
            <PrCard key={pr.id} pr={pr} />
          ))}
        </div>
      )}
    </div>
  );
}
