import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Download, Eye, EyeOff, Plus, Upload, X } from 'lucide-react';
import { DEFAULT_MESSAGE_TEMPLATE } from '@/lib/channelMessage';
import { fromImportPayload } from '@/lib/configTransfer';
import { tauriApi } from '@/services/tauriApi';
import type {
  AppSettings,
  ChannelProviderKind,
  ChannelSendResult,
  ConnectionStatus,
  ThemeMode,
} from '@/types/pr';

interface SettingsViewProps {
  settings: AppSettings;
  hasToken: boolean;
  onSave: (settings: AppSettings) => Promise<void>;
  onClose: () => void;
  initialTab?: SettingsTab;
}

type SettingsTab = 'general' | 'integrations';

const INTERVALS = [
  { label: '1m', secs: 60 },
  { label: '5m', secs: 300 },
  { label: '10m', secs: 600 },
  { label: '15m', secs: 900 },
  { label: '30m', secs: 1800 },
  { label: '1hr', secs: 3600 },
];

const PROVIDERS: { id: ChannelProviderKind; label: string }[] = [
  { id: 'ms_teams', label: 'MS Teams' },
  { id: 'slack', label: 'Slack' },
  { id: 'discord', label: 'Discord' },
  { id: 'generic', label: 'Generic Webhook' },
];

export default function SettingsView({
  settings,
  hasToken,
  onSave,
  onClose,
  initialTab = 'general',
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<AppSettings>(() => ({
    ...settings,
    channel: settings.channel ?? {
      provider: 'ms_teams',
      channelName: '',
      messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
      enabled: false,
    },
  }));
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [connStatus, setConnStatus] = useState<ConnectionStatus | null>(null);
  const [testing, setTesting] = useState(false);

  const [webhookInput, setWebhookInput] = useState('');
  const [showWebhook, setShowWebhook] = useState(false);
  const [hasWebhook, setHasWebhook] = useState(false);
  const [channelTest, setChannelTest] = useState<ChannelSendResult | null>(null);
  const [testingChannel, setTestingChannel] = useState(false);

  const [newUser, setNewUser] = useState('');
  const [userError, setUserError] = useState<string | null>(null);
  const [addingUser, setAddingUser] = useState(false);

  const [newScope, setNewScope] = useState('');
  const [saving, setSaving] = useState(false);
  const [transferStatus, setTransferStatus] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);

  useEffect(() => {
    void tauriApi.hasChannelWebhook().then(setHasWebhook);
  }, []);

  async function handleTestConnection() {
    setTesting(true);
    setConnStatus(null);
    try {
      const res = await tauriApi.testConnection(
        draft.graphqlUrl,
        tokenInput.trim() || undefined,
      );
      setConnStatus(res);
    } finally {
      setTesting(false);
    }
  }

  async function handleTestChannel() {
    setTestingChannel(true);
    setChannelTest(null);
    try {
      const res = await tauriApi.testChannelConnection(
        draft.channel.provider,
        webhookInput.trim() || undefined,
      );
      setChannelTest(res);
    } finally {
      setTestingChannel(false);
    }
  }

  async function handleAddUser() {
    const clean = newUser.trim().replace(/^@/, '');
    if (!clean) return;
    if (draft.trackedUsers.some((u) => u.login.toLowerCase() === clean.toLowerCase())) {
      setUserError(`@${clean} is already tracked.`);
      return;
    }
    setAddingUser(true);
    setUserError(null);
    try {
      if (tokenInput.trim()) {
        await tauriApi.saveToken(tokenInput.trim());
      }
      const user = await tauriApi.lookupGitHubUser(clean);
      setDraft((prev) => ({
        ...prev,
        trackedUsers: [...prev.trackedUsers, user],
      }));
      setNewUser('');
    } catch (err) {
      setUserError(String(err));
    } finally {
      setAddingUser(false);
    }
  }

  function handleAddScope() {
    const clean = newScope.trim();
    if (!clean) return;
    if (!draft.scopeFilters.includes(clean)) {
      setDraft((prev) => ({
        ...prev,
        scopeFilters: [...prev.scopeFilters, clean],
      }));
    }
    setNewScope('');
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (tokenInput.trim()) {
        await tauriApi.saveToken(tokenInput.trim());
        setTokenInput('');
      }
      if (webhookInput.trim()) {
        const saved = await tauriApi.saveChannelWebhook(webhookInput.trim());
        setHasWebhook(saved);
        setWebhookInput('');
      }
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleExport() {
    setTransferError(null);
    setTransferring(true);
    try {
      const saved = await tauriApi.exportConfig(draft);
      if (saved) {
        setTransferStatus('Config exported. Your Personal Access Token was not included.');
      }
    } catch (err) {
      setTransferStatus(null);
      setTransferError(String(err));
    } finally {
      setTransferring(false);
    }
  }

  async function handleImport() {
    setTransferError(null);
    setTransferStatus(null);
    setTransferring(true);
    try {
      const raw = await tauriApi.importConfig();
      if (raw == null) return;
      const next = fromImportPayload(raw, draft);
      setDraft(next);
      setTransferStatus('Config imported into this form. Save Changes to apply. Your PAT was kept.');
    } catch (err) {
      setTransferError(String(err));
    } finally {
      setTransferring(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-slate-700/60 px-3.5 py-2.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h2 className="text-sm font-semibold text-slate-100 leading-none">Settings</h2>
          <p className="mt-0.5 text-[10px] text-slate-400">
            Saved locally · Secrets stored in OS Keychain
          </p>
        </div>
      </div>

      <div className="mx-3.5 mt-2.5 grid grid-cols-2 rounded-xl border border-slate-700/60 bg-slate-800/60 p-0.5 text-xs font-medium">
        {(
          [
            { id: 'general' as const, label: 'General' },
            { id: 'integrations' as const, label: 'Integrations' },
          ]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg py-1.5 transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-slate-700/90 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
        {tab === 'general' ? (
          <>
            {/* GitHub Connection */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                GitHub Connection
              </h3>

              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Personal Access Token {hasToken && <span className="text-emerald-400">(Saved)</span>}
                </label>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={hasToken ? '•••••••••••••••• (leave blank to keep)' : 'ghp_... or github_pat_...'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {connStatus && (
                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${
                    connStatus.ok
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border border-red-500/30'
                  }`}
                >
                  {connStatus.ok ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Connected as @{connStatus.login}
                        {connStatus.rateLimit &&
                          ` · ${connStatus.rateLimit.remaining.toLocaleString()}/${connStatus.rateLimit.limit.toLocaleString()} left`}
                      </span>
                    </>
                  ) : (
                    <span>{connStatus.error}</span>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Enterprise GraphQL URL (optional)
                </label>
                <input
                  type="url"
                  value={draft.graphqlUrl}
                  onChange={(e) => setDraft({ ...draft, graphqlUrl: e.target.value })}
                  placeholder="https://api.github.com/graphql"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </section>

            {/* Tracked Users */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Tracked Users
              </h3>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddUser()}
                  placeholder="Add GitHub username..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={addingUser}
                  onClick={() => void handleAddUser()}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              {userError && <p className="text-[11px] text-red-400">{userError}</p>}

              <div className="flex flex-wrap gap-1.5">
                {draft.trackedUsers.map((u) => (
                  <span
                    key={u.login}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 pl-1 pr-2 py-0.5 text-[11px] text-slate-200"
                  >
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} alt={u.login} className="h-4 w-4 rounded-full" />
                    ) : (
                      <span className="h-4 w-4 rounded-full bg-slate-700" />
                    )}
                    @{u.login}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          trackedUsers: prev.trackedUsers.filter((x) => x.login !== u.login),
                        }))
                      }
                      className="text-slate-400 hover:text-red-400 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </section>

            {/* Scope & Filters */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Scope &amp; Filters
              </h3>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddScope()}
                  placeholder="org:my-org or owner/repo"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddScope}
                  className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs text-slate-200 cursor-pointer"
                >
                  Add
                </button>
              </div>

              {draft.scopeFilters.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {draft.scopeFilters.map((f) => (
                    <span
                      key={f}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300"
                    >
                      {f}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            scopeFilters: prev.scopeFilters.filter((x) => x !== f),
                          }))
                        }
                        className="text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>Hide draft PRs</span>
                <input
                  type="checkbox"
                  checked={draft.hideDrafts}
                  onChange={(e) => setDraft({ ...draft, hideDrafts: e.target.checked })}
                  className="accent-sky-500 h-4 w-4"
                />
              </label>
            </section>

            {/* Preferences */}
            <section className="space-y-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Preferences
              </h3>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300">Refresh interval</span>
                <div className="flex gap-1">
                  {INTERVALS.map((item) => (
                    <button
                      key={item.secs}
                      type="button"
                      onClick={() => setDraft({ ...draft, refreshIntervalSecs: item.secs })}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        draft.refreshIntervalSecs === item.secs
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>Desktop notifications</span>
                <input
                  type="checkbox"
                  checked={draft.notificationsEnabled}
                  onChange={(e) => setDraft({ ...draft, notificationsEnabled: e.target.checked })}
                  className="accent-sky-500 h-4 w-4"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>Launch at login</span>
                <input
                  type="checkbox"
                  checked={draft.launchAtLogin}
                  onChange={(e) => setDraft({ ...draft, launchAtLogin: e.target.checked })}
                  className="accent-sky-500 h-4 w-4"
                />
              </label>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300">Theme</span>
                <select
                  value={draft.theme}
                  onChange={(e) => setDraft({ ...draft, theme: e.target.value as ThemeMode })}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="system">System</option>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </div>
            </section>

            {/* Share Config */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Share Config
              </h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Exports exclude your Personal Access Token. Import replaces team settings in this form;
                Save to apply.
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={transferring}
                  onClick={() => void handleExport()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
                <button
                  type="button"
                  disabled={transferring}
                  onClick={() => void handleImport()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import
                </button>
              </div>
              {transferStatus && (
                <p className="text-[11px] text-emerald-400 leading-relaxed">{transferStatus}</p>
              )}
              {transferError && (
                <p className="text-[11px] text-red-400 leading-relaxed">{transferError}</p>
              )}
            </section>
          </>
        ) : (
          <>
            {/* Communication Channel */}
            <section className="space-y-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Communication Channel
              </h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Send review requests for selected PRs to one configured channel. Webhook URLs are
                stored in the OS Keychain.
              </p>

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>Enable channel messaging</span>
                <input
                  type="checkbox"
                  checked={draft.channel.enabled}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      channel: { ...draft.channel, enabled: e.target.checked },
                    })
                  }
                  className="accent-sky-500 h-4 w-4"
                />
              </label>

              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Provider</label>
                <select
                  value={draft.channel.provider}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      channel: {
                        ...draft.channel,
                        provider: e.target.value as ChannelProviderKind,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Channel name <span className="text-slate-500">(optional)</span>
                </label>
                <input
                  type="text"
                  value={draft.channel.channelName}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      channel: { ...draft.channel, channelName: e.target.value },
                    })
                  }
                  placeholder="#team-reviews"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Webhook URL{' '}
                  {hasWebhook && <span className="text-emerald-400">(Saved)</span>}
                </label>
                <div className="relative">
                  <input
                    type={showWebhook ? 'text' : 'password'}
                    value={webhookInput}
                    onChange={(e) => setWebhookInput(e.target.value)}
                    placeholder={
                      hasWebhook
                        ? '•••••••••••••••• (leave blank to keep)'
                        : 'https://...'
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWebhook((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showWebhook ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-[11px] text-slate-300">Message template</label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        channel: {
                          ...draft.channel,
                          messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
                        },
                      })
                    }
                    className="text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Reset to default
                  </button>
                </div>
                <textarea
                  value={draft.channel.messageTemplate}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      channel: { ...draft.channel, messageTemplate: e.target.value },
                    })
                  }
                  rows={5}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none resize-y min-h-[96px]"
                />
                <p className="mt-1 text-[10px] text-slate-500 leading-relaxed">
                  Placeholders: {'{{pr_list}}'}, {'{{count}}'}, {'{{sender}}'}
                </p>
              </div>

              {channelTest && (
                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${
                    channelTest.ok
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border border-red-500/30'
                  }`}
                >
                  {channelTest.ok ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Test message sent successfully.</span>
                    </>
                  ) : (
                    <span>{channelTest.error}</span>
                  )}
                </div>
              )}
            </section>

            {/* Future AI Agent placeholder */}
            <section className="space-y-1.5 rounded-xl border border-dashed border-slate-700/70 bg-slate-800/30 px-3 py-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                AI Agent
              </h3>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Coming later — configure AI-assisted review workflows here.
              </p>
            </section>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-700/60 px-3.5 py-2.5">
        {tab === 'general' ? (
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestConnection()}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {testing ? 'Testing...' : 'Test Connection'}
          </button>
        ) : (
          <button
            type="button"
            disabled={testingChannel}
            onClick={() => void handleTestChannel()}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {testingChannel ? 'Testing...' : 'Test Channel'}
          </button>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="flex-1 rounded-lg bg-sky-500 hover:bg-sky-400 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}
