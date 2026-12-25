import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import { DEFAULT_MESSAGE_TEMPLATE } from '@/lib/channelMessage';
import { CONFIG_EXPORT_FILENAME, toExportPayload } from '@/lib/configTransfer';
import type {
  AgentActionKind,
  AgentCliCheckResult,
  AgentInstructionFile,
  AgentPreflightResult,
  AgentProviderKind,
  AgentRunResult,
  AgentSettings,
  AppSettings,
  ChannelPrRef,
  ChannelProviderKind,
  ChannelSendResult,
  ConnectionStatus,
  PrSnapshot,
  TrackedUser,
} from '@/types/pr';

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const defaultSettings: AppSettings = {
  graphqlUrl: 'https://api.github.com/graphql',
  trackedUsers: [],
  scopeFilters: [],
  hideDrafts: true,
  staleDays: 3,
  refreshIntervalSecs: 120,
  notificationsEnabled: true,
  launchAtLogin: true,
  leanMode: false,
  theme: 'dark',
  onboardingDismissed: false,
  channel: {
    provider: 'ms_teams',
    channelName: '',
    messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
    enabled: false,
  },
  agent: {
    enabled: false,
    provider: 'cursor',
    executablePath: null,
    customArgs: [],
    repoMappings: [],
  },
};

export const emptySnapshot: PrSnapshot = {
  prs: [],
  summary: {
    needsAttention: 0,
    readyToMerge: 0,
    checksPassed: 0,
    pending: 0,
    teamOpen: 0,
    myOpen: 0,
    toReview: 0,
    totalUnique: 0,
  },
  hasToken: false,
  isPaused: false,
};

export const tauriApi = {
  async getSnapshot(): Promise<PrSnapshot> {
    if (!isTauri()) return emptySnapshot;
    return invoke<PrSnapshot>('get_snapshot');
  },

  async refreshNow(): Promise<PrSnapshot> {
    if (!isTauri()) return emptySnapshot;
    return invoke<PrSnapshot>('refresh_now');
  },

  async getSettings(): Promise<AppSettings> {
    if (!isTauri()) return defaultSettings;
    return invoke<AppSettings>('get_settings');
  },

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    if (!isTauri()) return settings;
    return invoke<AppSettings>('save_settings', { settings });
  },

  async saveToken(token: string): Promise<boolean> {
    if (!isTauri()) return token.trim().length > 0;
    return invoke<boolean>('save_token', { token });
  },

  async testConnection(graphqlUrl: string, token?: string): Promise<ConnectionStatus> {
    if (!isTauri()) {
      return { ok: false, error: 'Run inside Tauri desktop shell to test GitHub connection.' };
    }
    return invoke<ConnectionStatus>('test_connection', { graphqlUrl, token: token || null });
  },

  async lookupGitHubUser(login: string): Promise<TrackedUser> {
    if (!isTauri()) {
      return { login, name: login, avatarUrl: '', enabled: true };
    }
    return invoke<TrackedUser>('lookup_github_user', { login });
  },

  async getPinned(): Promise<boolean> {
    if (!isTauri()) return false;
    return invoke<boolean>('get_pinned');
  },

  async setPinned(pinned: boolean): Promise<boolean> {
    if (!isTauri()) return pinned;
    return invoke<boolean>('set_pinned', { pinned });
  },

  async setPaused(paused: boolean): Promise<boolean> {
    if (!isTauri()) return paused;
    return invoke<boolean>('set_paused', { paused });
  },

  async hidePopover(): Promise<void> {
    if (!isTauri()) return;
    await invoke<void>('hide_popover');
  },

  async setAutoHideSuppressed(suppressed: boolean): Promise<void> {
    if (!isTauri()) return;
    await invoke<void>('set_auto_hide_suppressed', { suppressed });
  },

  async openExternal(url: string): Promise<void> {
    if (!isTauri()) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    await openUrl(url);
  },

  async enableAutoMerge(prId: string): Promise<PrSnapshot> {
    if (!isTauri()) {
      throw new Error('Run inside Tauri desktop shell to enable auto-merge.');
    }
    return invoke<PrSnapshot>('enable_auto_merge', { prId });
  },

  /** Opens a native Save dialog and writes shareable config JSON. Returns false if cancelled. */
  async exportConfig(settings: AppSettings): Promise<boolean> {
    if (!isTauri()) {
      throw new Error('Run inside Tauri desktop shell to export config.');
    }
    await this.setAutoHideSuppressed(true);
    try {
      const path = await save({
        title: 'Export PR Pulse Config',
        defaultPath: CONFIG_EXPORT_FILENAME,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (!path) return false;

      const payload = toExportPayload(settings);
      await invoke<void>('write_config_export', {
        path,
        contents: `${JSON.stringify(payload, null, 2)}\n`,
      });
      return true;
    } finally {
      await this.setAutoHideSuppressed(false);
    }
  },

  /** Opens a native Open dialog and returns parsed JSON, or null if cancelled. */
  async importConfig(): Promise<unknown | null> {
    if (!isTauri()) {
      throw new Error('Run inside Tauri desktop shell to import config.');
    }
    await this.setAutoHideSuppressed(true);
    try {
      const selected = await open({
        title: 'Import PR Pulse Config',
        multiple: false,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (!selected) return null;

      const path = Array.isArray(selected) ? selected[0] : selected;
      if (!path) return null;

      const text = await invoke<string>('read_config_import', { path });
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new Error('Invalid config: file is not valid JSON.');
      }
    } finally {
      await this.setAutoHideSuppressed(false);
    }
  },

  async saveChannelWebhook(url: string): Promise<boolean> {
    if (!isTauri()) return url.trim().length > 0;
    return invoke<boolean>('save_channel_webhook', { url });
  },

  async hasChannelWebhook(): Promise<boolean> {
    if (!isTauri()) return false;
    return invoke<boolean>('has_channel_webhook');
  },

  async testChannelConnection(
    provider: ChannelProviderKind,
    webhookUrl?: string,
  ): Promise<ChannelSendResult> {
    if (!isTauri()) {
      return { ok: false, error: 'Run inside Tauri desktop shell to test the channel.' };
    }
    return invoke<ChannelSendResult>('test_channel_connection', {
      provider,
      webhookUrl: webhookUrl || null,
    });
  },

  async sendChannelMessage(message: string, prs: ChannelPrRef[]): Promise<ChannelSendResult> {
    if (!isTauri()) {
      return { ok: false, error: 'Run inside Tauri desktop shell to send channel messages.' };
    }
    return invoke<ChannelSendResult>('send_channel_message', { message, prs });
  },

  async onSnapshotUpdated(handler: (snapshot: PrSnapshot) => void): Promise<UnlistenFn> {
    if (!isTauri()) return () => {};
    return listen<PrSnapshot>('pr-data-updated', (event) => handler(event.payload));
  },

  async checkAgentCli(agentSettings: AgentSettings): Promise<AgentCliCheckResult> {
    if (!isTauri()) {
      return {
        ok: false,
        executable: agentSettings.executablePath || agentSettings.provider,
        gitOk: false,
        ghOk: false,
        error: 'Run inside Tauri desktop shell to check agent CLI.',
      };
    }
    return invoke<AgentCliCheckResult>('check_agent_cli', { agentSettings });
  },

  async saveAgentApiKey(provider: AgentProviderKind, apiKey: string): Promise<boolean> {
    if (!isTauri()) return apiKey.trim().length > 0;
    return invoke<boolean>('save_agent_api_key', { provider, apiKey });
  },

  async hasAgentApiKey(provider: AgentProviderKind): Promise<boolean> {
    if (!isTauri()) return false;
    return invoke<boolean>('has_agent_api_key', { provider });
  },

  async getAgentInstructions(file: AgentInstructionFile): Promise<string> {
    if (!isTauri()) return '';
    return invoke<string>('get_agent_instructions', { file });
  },

  async saveAgentInstructions(file: AgentInstructionFile, contents: string): Promise<void> {
    if (!isTauri()) return;
    await invoke<void>('save_agent_instructions', { file, contents });
  },

  async resetAgentInstructions(file: AgentInstructionFile): Promise<string> {
    if (!isTauri()) return '';
    return invoke<string>('reset_agent_instructions', { file });
  },

  async agentPreflight(prId: string): Promise<AgentPreflightResult> {
    if (!isTauri()) {
      throw new Error('Run inside Tauri desktop shell to run agent preflight.');
    }
    return invoke<AgentPreflightResult>('agent_preflight', { prId });
  },

  async runAgent(prId: string, action: AgentActionKind): Promise<AgentRunResult> {
    if (!isTauri()) {
      throw new Error('Run inside Tauri desktop shell to run an agent.');
    }
    return invoke<AgentRunResult>('run_agent', { prId, action });
  },

  async getAgentRunStatus(prId: string): Promise<AgentRunResult | null> {
    if (!isTauri()) return null;
    return invoke<AgentRunResult | null>('get_agent_run_status', { prId });
  },

  async onAgentRunStatus(handler: (status: AgentRunResult) => void): Promise<UnlistenFn> {
    if (!isTauri()) return () => {};
    return listen<AgentRunResult>('agent-run-status', (event) => handler(event.payload));
  },

  async pickDirectory(title = 'Select Repository Folder'): Promise<string | null> {
    if (!isTauri()) return null;
    await this.setAutoHideSuppressed(true);
    try {
      const selected = await open({ title, directory: true, multiple: false });
      return typeof selected === 'string' ? selected : null;
    } finally {
      await this.setAutoHideSuppressed(false);
    }
  },

  async pickFile(title = 'Select Instructions File'): Promise<string | null> {
    if (!isTauri()) return null;
    await this.setAutoHideSuppressed(true);
    try {
      const selected = await open({ title, directory: false, multiple: false });
      return typeof selected === 'string' ? selected : null;
    } finally {
      await this.setAutoHideSuppressed(false);
    }
  },
};
