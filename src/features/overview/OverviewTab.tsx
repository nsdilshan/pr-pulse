import { CheckCircle2, Info, Settings } from 'lucide-react';
import { StatsBar } from './StatsBar';
import { PrCard } from '@/features/prs/PrCard';
import type { ActiveTab, AppSettings, PrSnapshot } from '@/types/pr';

interface OverviewTabProps {
  snapshot: PrSnapshot;
  settings: AppSettings;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
  onOpenIntegrations: () => void;
  onDismissOnboarding: () => void;
}

const READY_TO_MERGE_LIMIT = 5;

export function OverviewTab({
  snapshot,
  settings,
  onSelectTab,
  onOpenSettings,
  onOpenIntegrations,
  onDismissOnboarding,
}: OverviewTabProps) {
  const visiblePrs = settings.hideDrafts
    ? snapshot.prs.filter((p) => !p.isDraft)
    : snapshot.prs;
  const attentionPrs = visiblePrs.filter((p) => p.needsAttention);
  const myAttention = attentionPrs.filter(
    (p) => p.categories.includes('authored') || p.categories.includes('review_requested'),
  );
  const myAttentionIds = new Set(myAttention.map((p) => p.id));
  const teamAttention = attentionPrs.filter(
    (p) => !myAttentionIds.has(p.id) && p.categories.includes('team'),
  );
  const readyToMergePrs = visiblePrs.filter((p) => p.isReadyToMerge);
  const displayedReadyPrs = readyToMergePrs.slice(0, READY_TO_MERGE_LIMIT);

  if (!snapshot.hasToken) {
    return (
      <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
        <div className="rounded-2xl bg-sky-500/15 p-3 text-sky-400 border border-sky-500/30">
          <Settings className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-sm font-semibold text-slate-100">Connect your GitHub account</h2>
        <p className="mt-1 text-xs text-slate-400 max-w-[260px]">
          Add a GitHub Personal Access Token in Settings to monitor your PRs and track teammates.
          Your token is stored securely in your OS keychain.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-4 rounded-lg bg-sky-500 hover:bg-sky-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors cursor-pointer"
        >
          Open Settings
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <StatsBar summary={snapshot.summary} onSelectTab={onSelectTab} />

      {!settings.onboardingDismissed && (
        <div className="flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-400" />
          <div className="flex-1">
            Tip: Pin PR Pulse next to the Windows clock under{' '}
            <span className="font-medium">
              Settings &gt; Personalization &gt; Taskbar &gt; Other system tray icons
            </span>
            .
          </div>
          <button
            type="button"
            onClick={onDismissOnboarding}
            className="text-sky-300 hover:text-white font-medium cursor-pointer"
          >
            Got it
          </button>
        </div>
      )}

      <div className="space-y-3">
        {attentionPrs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-700/50 bg-slate-800/40 py-8 text-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-400" />
            <p className="mt-2 text-xs font-medium text-slate-200">All clear!</p>
            <p className="text-[11px] text-slate-400">No PRs need your immediate attention.</p>
          </div>
        ) : (
          <>
            {myAttention.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Needs Attention · Mine
                  </span>
                  <span className="text-[10px] text-slate-500">{myAttention.length} items</span>
                </div>
                <div className="space-y-2">
                  {myAttention.map((pr) => (
                    <PrCard
                      key={pr.id}
                      pr={pr}
                      agentSettings={settings.agent}
                      onOpenIntegrations={onOpenIntegrations}
                    />
                  ))}
                </div>
              </div>
            )}

            {teamAttention.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Needs Attention · Team
                  </span>
                  <span className="text-[10px] text-slate-500">{teamAttention.length} items</span>
                </div>
                <div className="space-y-2">
                  {teamAttention.map((pr) => (
                    <PrCard key={pr.id} pr={pr} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {displayedReadyPrs.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/90">
                Ready to Merge
              </span>
              <span className="text-[10px] text-slate-500">
                {readyToMergePrs.length > READY_TO_MERGE_LIMIT
                  ? `${READY_TO_MERGE_LIMIT} of ${readyToMergePrs.length}`
                  : `${readyToMergePrs.length} ${readyToMergePrs.length === 1 ? 'item' : 'items'}`}
              </span>
            </div>
            <div className="space-y-2">
              {displayedReadyPrs.map((pr) => (
                <PrCard key={pr.id} pr={pr} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
