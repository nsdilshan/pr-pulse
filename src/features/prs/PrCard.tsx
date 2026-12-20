import {
  AlertCircle,
  CheckCircle2,
  Clock,
  GitMerge,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/format';
import { tauriApi } from '@/services/tauriApi';
import type { PrItem } from '@/types/pr';

interface PrCardProps {
  pr: PrItem;
}

function StatusPill({ pr }: { pr: PrItem }) {
  if (pr.hasConflicts) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-300 border border-rose-500/30">
        <GitMerge className="h-3 w-3" />
        Conflict
      </span>
    );
  }
  if (pr.checkState === 'failure') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-300 border border-red-500/30">
        <XCircle className="h-3 w-3" />
        Checks failed
      </span>
    );
  }
  if (pr.reviewDecision === 'changes_requested') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300 border border-amber-500/30">
        <AlertCircle className="h-3 w-3" />
        Changes requested
      </span>
    );
  }
  if (pr.categories.includes('review_requested')) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300 border border-sky-500/30">
        <AlertCircle className="h-3 w-3" />
        Review requested
      </span>
    );
  }
  if (pr.checkState === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300 border border-amber-500/30">
        <Clock className="h-3 w-3" />
        Running
      </span>
    );
  }
  if (pr.isReadyToMerge) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
        <CheckCircle2 className="h-3 w-3" />
        Ready
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/25">
      <CheckCircle2 className="h-3 w-3" />
      Passed
    </span>
  );
}

export function PrCard({ pr }: PrCardProps) {
  return (
    <button
      type="button"
      onClick={() => void tauriApi.openExternal(pr.url)}
      className="group w-full text-left rounded-xl border border-slate-700/60 bg-slate-800/65 hover:bg-slate-800/95 hover:border-slate-600/80 px-3 py-2.5 transition-colors cursor-pointer"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-semibold text-slate-100 leading-snug line-clamp-2 group-hover:text-sky-300 transition-colors">
          {pr.title}
        </p>
        {pr.isStale && (
          <span className="shrink-0 rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-medium text-orange-300">
            Stale
          </span>
        )}
      </div>

      <p className="mt-0.5 text-[11px] text-slate-400 truncate">
        {pr.repoFullName} <span className="text-slate-500">#{pr.number}</span>
      </p>
      <p className="text-[11px] text-slate-500">
        by <span className="text-slate-400">{pr.authorLogin}</span> ·{' '}
        {formatRelativeTime(pr.updatedAt)}
        {pr.isDraft && <span className="ml-1.5 text-slate-400">(Draft)</span>}
      </p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <StatusPill pr={pr} />

          {pr.reviewers.length > 0 && (
            <div className="flex -space-x-1.5">
              {pr.reviewers.slice(0, 4).map((rev) => (
                <div
                  key={rev.login}
                  title={`${rev.login} (${rev.state.replace('_', ' ')})`}
                  className="relative h-5 w-5 rounded-full ring-1 ring-slate-900 bg-slate-700 overflow-hidden"
                >
                  {rev.avatarUrl ? (
                    <img
                      src={rev.avatarUrl}
                      alt={rev.login}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[9px] text-slate-200">
                      {rev.login.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-slate-900 ${
                      rev.state === 'approved'
                        ? 'bg-emerald-400'
                        : rev.state === 'changes_requested'
                          ? 'bg-red-400'
                          : 'bg-amber-400'
                    }`}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/50 px-1.5 py-0.5 text-[11px] text-slate-400">
          <MessageSquare className="h-3 w-3" />
          {pr.commentCount}
        </span>
      </div>
    </button>
  );
}
