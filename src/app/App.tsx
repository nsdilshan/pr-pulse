import { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  GitPullRequest,
  Pin,
  PinOff,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { usePrData } from '@/hooks/usePrData';
import { formatRelativeTime, getGitHubWebBase } from '@/lib/format';
import { tauriApi } from '@/services/tauriApi';
import { OverviewTab } from '@/features/overview/OverviewTab';
import { MyPrsTab } from '@/features/prs/MyPrsTab';
import { TeamTab } from '@/features/team/TeamTab';
import type { ActiveTab } from '@/types/pr';

const SettingsView = lazy(() => import('@/features/settings/SettingsView'));

export function App() {
  const { snapshot, settings, isRefreshing, isPinned, refresh, togglePin, updateSettings } =
    usePrData();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'integrations'>('general');

  function openSettings(tab: 'general' | 'integrations' = 'general') {
    setSettingsTab(tab);
    setShowSettings(true);
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showSettings) {
          setShowSettings(false);
        } else {
          void tauriApi.hidePopover();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSettings]);

  const githubBase = getGitHubWebBase(settings.graphqlUrl);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900 text-slate-100 [filter:drop-shadow(0_18px_28px_rgb(0_0_0/0.45))]">
      {showSettings ? (
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Loading settings...
            </div>
          }
        >
          <SettingsView
            settings={settings}
            hasToken={snapshot.hasToken}
            initialTab={settingsTab}
            onSave={updateSettings}
            onClose={() => setShowSettings(false)}
          />
        </Suspense>
      ) : (
        <>
          {/* Header */}
          <header className="flex items-center justify-between px-3.5 pt-3 pb-2">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-800 border border-slate-700/80 text-sky-400">
                <GitPullRequest className="h-3.5 w-3.5" />
              </div>
              <span className="text-sm font-semibold tracking-tight">PR Pulse</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void refresh()}
                title="Refresh now"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => void togglePin()}
                title={isPinned ? 'Unpin popover' : 'Pin popover open'}
                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                  isPinned
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                {isPinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => openSettings('general')}
                title="Settings"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void tauriApi.openExternal(`${githubBase}/pulls`)}
                className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-sky-400 hover:bg-sky-500/10 transition-colors cursor-pointer"
              >
                GitHub
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          </header>

          {/* Navigation Tabs */}
          <nav className="mx-3.5 grid grid-cols-3 rounded-xl border border-slate-700/60 bg-slate-800/60 p-0.5 text-xs font-medium">
            {(
              [
                { id: 'overview', label: 'Overview', badge: snapshot.summary.needsAttention },
                { id: 'my-prs', label: 'My PRs', badge: snapshot.summary.myOpen },
                { id: 'team', label: 'Team', badge: snapshot.summary.teamOpen },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-slate-700/90 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === 'overview' && tab.badge > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                )}
              </button>
            ))}
          </nav>

          {/* Error Banner */}
          {snapshot.error && (
            <div className="mx-3.5 mt-2 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1.5 text-[11px] text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span className="line-clamp-2">{snapshot.error}</span>
            </div>
          )}

          {/* Main Content */}
          <main className="flex-1 overflow-y-auto px-3.5 py-3">
            {activeTab === 'overview' && (
              <OverviewTab
                snapshot={snapshot}
                settings={settings}
                onSelectTab={setActiveTab}
                onOpenSettings={() => openSettings('general')}
                onOpenIntegrations={() => openSettings('integrations')}
                onDismissOnboarding={() =>
                  void updateSettings({ ...settings, onboardingDismissed: true })
                }
              />
            )}
            {activeTab === 'my-prs' && (
              <MyPrsTab
                prs={snapshot.prs}
                settings={settings}
                hideDrafts={settings.hideDrafts}
                senderLogin={snapshot.viewerLogin}
                onOpenIntegrations={() => openSettings('integrations')}
              />
            )}
            {activeTab === 'team' && (
              <TeamTab
                prs={snapshot.prs}
                settings={settings}
                senderLogin={snapshot.viewerLogin}
                onOpenSettings={() => openSettings('general')}
                onOpenIntegrations={() => openSettings('integrations')}
              />
            )}
          </main>

          {/* Footer */}
          <footer className="flex items-center gap-2 border-t border-slate-700/60 px-3.5 py-2 text-[11px] text-slate-400">
            <span
              className="min-w-0 flex-1 truncate"
              title={
                snapshot.isPaused
                  ? 'Polling paused'
                  : snapshot.updatedAt
                    ? `Updated ${formatRelativeTime(snapshot.updatedAt)} · ${snapshot.summary.needsAttention} needing attention`
                    : undefined
              }
            >
              {snapshot.isPaused
                ? 'Polling paused'
                : snapshot.updatedAt
                  ? `Updated ${formatRelativeTime(snapshot.updatedAt)} · ${snapshot.summary.needsAttention} needing attention`
                  : 'Ready'}
            </span>
            <button
              type="button"
              onClick={() => void tauriApi.openExternal(`${githubBase}/pulls`)}
              className="shrink-0 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors cursor-pointer"
            >
              View all ({snapshot.summary.totalUnique})
            </button>
          </footer>
        </>
      )}
    </div>
  );
}
