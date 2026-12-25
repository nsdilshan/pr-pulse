import { useEffect, useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { SelectionActionBar } from '@/features/channels/SelectionActionBar';
import { SendMessageModal } from '@/features/channels/SendMessageModal';
import { groupTeamPrCounts } from '@/lib/format';
import { PrCard } from '@/features/prs/PrCard';
import { tauriApi } from '@/services/tauriApi';
import type { AppSettings, PrItem } from '@/types/pr';

interface TeamTabProps {
  prs: PrItem[];
  settings: AppSettings;
  senderLogin?: string | null;
  onOpenSettings: () => void;
  onOpenIntegrations: () => void;
}

export function TeamTab({
  prs,
  settings,
  senderLogin,
  onOpenSettings,
  onOpenIntegrations,
}: TeamTabProps) {
  const [selectedUser, setSelectedUser] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showSendModal, setShowSendModal] = useState(false);
  const [hasWebhook, setHasWebhook] = useState(false);

  const enabledUsers = settings.trackedUsers.filter((u) => u.enabled);
  const teamPrs = useMemo(
    () =>
      prs.filter(
        (p) => p.categories.includes('team') && (!settings.hideDrafts || !p.isDraft),
      ),
    [prs, settings.hideDrafts],
  );
  const counts = groupTeamPrCounts(teamPrs);

  useEffect(() => {
    void tauriApi.hasChannelWebhook().then(setHasWebhook);
  }, [settings.channel]);

  const visiblePrs = useMemo(
    () =>
      selectedUser === 'all'
        ? teamPrs
        : teamPrs.filter((p) => p.authorLogin.toLowerCase() === selectedUser.toLowerCase()),
    [selectedUser, teamPrs],
  );

  useEffect(() => {
    const visibleIds = new Set(visiblePrs.map((pr) => pr.id));
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => visibleIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visiblePrs]);

  function toggleSelect(prId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(prId)) next.delete(prId);
      else next.add(prId);
      return next;
    });
  }

  if (enabledUsers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
        <div className="rounded-2xl bg-slate-800 p-3 text-sky-400 border border-slate-700">
          <UserPlus className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-slate-100">Track teammates&apos; PRs</h3>
        <p className="mt-1 text-xs text-slate-400 max-w-[260px]">
          Add any GitHub usernames in Settings to see their open pull requests, CI health, and
          review status in one place.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-4 rounded-lg bg-sky-500 hover:bg-sky-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors cursor-pointer"
        >
          Add Tracked Users
        </button>
      </div>
    );
  }

  const selectedPrs = visiblePrs.filter((pr) => selectedIds.has(pr.id));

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
        <button
          type="button"
          onClick={() => setSelectedUser('all')}
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            selectedUser === 'all'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
              : 'bg-slate-800/70 text-slate-400 border border-slate-700/60 hover:text-slate-200'
          }`}
        >
          All ({teamPrs.length})
        </button>

        {enabledUsers.map((user) => (
          <button
            key={user.login}
            type="button"
            onClick={() => setSelectedUser(user.login)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full pl-1 pr-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              selectedUser === user.login
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'bg-slate-800/70 text-slate-300 border border-slate-700/60 hover:text-white'
            }`}
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.login}
                className="h-4 w-4 rounded-full object-cover"
                loading="lazy"
              />
            ) : (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-700 text-[9px]">
                {user.login.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span>{user.login}</span>
            <span className="text-slate-400">({counts[user.login] ?? 0})</span>
          </button>
        ))}
      </div>

      {visiblePrs.length === 0 ? (
        <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 py-8 text-center text-xs text-slate-400">
          No open pull requests for{' '}
          {selectedUser === 'all' ? 'tracked users' : `@${selectedUser}`}.
        </div>
      ) : (
        <div className="space-y-2">
          {visiblePrs.map((pr) => (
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
