import { useEffect, useMemo, useState } from 'react';
import { SelectionActionBar } from '@/features/channels/SelectionActionBar';
import { SendMessageModal } from '@/features/channels/SendMessageModal';
import { filterMyPrs } from '@/lib/format';
import { tauriApi } from '@/services/tauriApi';
import { PrCard } from './PrCard';
import type { AppSettings, PrItem } from '@/types/pr';

interface MyPrsTabProps {
  prs: PrItem[];
  settings: AppSettings;
  hideDrafts?: boolean;
  senderLogin?: string | null;
  onOpenIntegrations: () => void;
}

type MyFilter = 'all' | 'failing' | 'ready' | 'to-review' | 'drafts';

const FILTERS: { id: MyFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'to-review', label: 'To Review' },
  { id: 'failing', label: 'Failing' },
  { id: 'ready', label: 'Ready' },
  { id: 'drafts', label: 'Drafts' },
];

export function MyPrsTab({
  prs,
  settings,
  hideDrafts = false,
  senderLogin,
  onOpenIntegrations,
}: MyPrsTabProps) {
  const [filter, setFilter] = useState<MyFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showSendModal, setShowSendModal] = useState(false);
  const [hasWebhook, setHasWebhook] = useState(false);

  const activeFilter = hideDrafts && filter === 'drafts' ? 'all' : filter;
  const visiblePrs = hideDrafts ? prs.filter((pr) => !pr.isDraft) : prs;
  const availableFilters = hideDrafts ? FILTERS.filter((f) => f.id !== 'drafts') : FILTERS;
  const myAuthored = filterMyPrs(visiblePrs, activeFilter);
  const myReviews = visiblePrs.filter((pr) => pr.categories.includes('review_requested'));

  const selectablePrs = useMemo(() => {
    if (activeFilter === 'all') {
      const byId = new Map<string, PrItem>();
      for (const pr of [...myAuthored, ...myReviews]) {
        byId.set(pr.id, pr);
      }
      return [...byId.values()];
    }
    return myAuthored;
  }, [activeFilter, myAuthored, myReviews]);

  useEffect(() => {
    void tauriApi.hasChannelWebhook().then(setHasWebhook);
  }, [settings.channel]);

  useEffect(() => {
    const visibleIds = new Set(selectablePrs.map((pr) => pr.id));
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => visibleIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [selectablePrs]);

  function toggleSelect(prId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(prId)) next.delete(prId);
      else next.add(prId);
      return next;
    });
  }

  const selectedPrs = selectablePrs.filter((pr) => selectedIds.has(pr.id));

  return (
    <div className="space-y-2.5">
      <SelectionActionBar
        count={selectedIds.size}
        settings={settings}
        channelConfigured={hasWebhook}
        onClear={() => setSelectedIds(new Set())}
        onSend={() => setShowSendModal(true)}
        onConfigure={onOpenIntegrations}
      />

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
                  <PrCard
                    key={pr.id}
                    pr={pr}
                    selectable={settings.channel.enabled}
                    selected={selectedIds.has(pr.id)}
                    onToggleSelect={toggleSelect}
                    agentSettings={settings.agent}
                    onOpenIntegrations={onOpenIntegrations}
                  />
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
                  <PrCard
                    key={pr.id}
                    pr={pr}
                    selectable={settings.channel.enabled}
                    selected={selectedIds.has(pr.id)}
                    onToggleSelect={toggleSelect}
                  />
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
            <PrCard
              key={pr.id}
              pr={pr}
              selectable={settings.channel.enabled}
              selected={selectedIds.has(pr.id)}
              onToggleSelect={toggleSelect}
              agentSettings={settings.agent}
              onOpenIntegrations={onOpenIntegrations}
            />
          ))}
        </div>
      )}

      {showSendModal && (
        <SendMessageModal
          prs={selectedPrs}
          settings={settings}
          senderLogin={senderLogin}
          onClose={() => setShowSendModal(false)}
          onSent={() => {
            setShowSendModal(false);
            setSelectedIds(new Set());
          }}
        />
      )}
    </div>
  );
}
