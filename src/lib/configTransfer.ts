import type { AppSettings, ThemeMode, TrackedUser } from '@/types/pr';

export const CONFIG_EXPORT_APP = 'pr-pulse';
export const CONFIG_EXPORT_VERSION = 1;
export const CONFIG_EXPORT_FILENAME = 'pr-pulse-config.json';

export interface ShareableSettings {
  graphqlUrl: string;
  trackedUsers: TrackedUser[];
  scopeFilters: string[];
  hideDrafts: boolean;
  staleDays: number;
  refreshIntervalSecs: number;
  notificationsEnabled: boolean;
  leanMode: boolean;
  theme: ThemeMode;
}

export interface ConfigExportPayload {
  version: number;
  app: string;
  exportedAt: string;
  settings: ShareableSettings;
}

const THEMES = new Set<ThemeMode>(['system', 'dark', 'light']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && THEMES.has(value as ThemeMode);
}

function parseTrackedUser(value: unknown): TrackedUser | null {
  if (!isRecord(value) || typeof value.login !== 'string' || !value.login.trim()) {
    return null;
  }
  return {
    login: value.login.trim(),
    name: typeof value.name === 'string' || value.name === null ? value.name : null,
    avatarUrl: typeof value.avatarUrl === 'string' ? value.avatarUrl : '',
    enabled: typeof value.enabled === 'boolean' ? value.enabled : true,
  };
}

function parseShareableSettings(value: unknown): ShareableSettings {
  if (!isRecord(value)) {
    throw new Error('Invalid config: settings object is required.');
  }

  if (typeof value.graphqlUrl !== 'string' || !value.graphqlUrl.trim()) {
    throw new Error('Invalid config: graphqlUrl must be a non-empty string.');
  }
  if (!Array.isArray(value.trackedUsers)) {
    throw new Error('Invalid config: trackedUsers must be an array.');
  }
  if (!Array.isArray(value.scopeFilters)) {
    throw new Error('Invalid config: scopeFilters must be an array.');
  }
  if (typeof value.hideDrafts !== 'boolean') {
    throw new Error('Invalid config: hideDrafts must be a boolean.');
  }
  if (typeof value.staleDays !== 'number' || !Number.isFinite(value.staleDays) || value.staleDays < 1) {
    throw new Error('Invalid config: staleDays must be a positive number.');
  }
  if (
    typeof value.refreshIntervalSecs !== 'number' ||
    !Number.isFinite(value.refreshIntervalSecs) ||
    value.refreshIntervalSecs < 1
  ) {
    throw new Error('Invalid config: refreshIntervalSecs must be a positive number.');
  }
  if (typeof value.notificationsEnabled !== 'boolean') {
    throw new Error('Invalid config: notificationsEnabled must be a boolean.');
  }
  if (typeof value.leanMode !== 'boolean') {
    throw new Error('Invalid config: leanMode must be a boolean.');
  }
  if (!isThemeMode(value.theme)) {
    throw new Error('Invalid config: theme must be system, dark, or light.');
  }

  const trackedUsers: TrackedUser[] = [];
  for (const entry of value.trackedUsers) {
    const user = parseTrackedUser(entry);
    if (!user) {
      throw new Error('Invalid config: trackedUsers entries must include a login.');
    }
    trackedUsers.push(user);
  }

  const scopeFilters: string[] = [];
  for (const entry of value.scopeFilters) {
    if (typeof entry !== 'string' || !entry.trim()) {
      throw new Error('Invalid config: scopeFilters must be non-empty strings.');
    }
    scopeFilters.push(entry.trim());
  }

  return {
    graphqlUrl: value.graphqlUrl.trim(),
    trackedUsers,
    scopeFilters,
    hideDrafts: value.hideDrafts,
    staleDays: Math.floor(value.staleDays),
    refreshIntervalSecs: Math.floor(value.refreshIntervalSecs),
    notificationsEnabled: value.notificationsEnabled,
    leanMode: value.leanMode,
    theme: value.theme,
  };
}

export function toShareableSettings(settings: AppSettings): ShareableSettings {
  return {
    graphqlUrl: settings.graphqlUrl,
    trackedUsers: settings.trackedUsers,
    scopeFilters: settings.scopeFilters,
    hideDrafts: settings.hideDrafts,
    staleDays: settings.staleDays,
    refreshIntervalSecs: settings.refreshIntervalSecs,
    notificationsEnabled: settings.notificationsEnabled,
    leanMode: settings.leanMode,
    theme: settings.theme,
  };
}

export function toExportPayload(
  settings: AppSettings,
  exportedAt: string = new Date().toISOString(),
): ConfigExportPayload {
  return {
    version: CONFIG_EXPORT_VERSION,
    app: CONFIG_EXPORT_APP,
    exportedAt,
    settings: toShareableSettings(settings),
  };
}

export function parseConfigExport(raw: unknown): ConfigExportPayload {
  if (!isRecord(raw)) {
    throw new Error('Invalid config: expected a JSON object.');
  }

  if (raw.app !== CONFIG_EXPORT_APP) {
    throw new Error('Invalid config: file is not a PR Pulse config export.');
  }
  if (raw.version !== CONFIG_EXPORT_VERSION) {
    throw new Error(`Unsupported config version: ${String(raw.version)}.`);
  }
  if (typeof raw.exportedAt !== 'string' || !raw.exportedAt.trim()) {
    throw new Error('Invalid config: exportedAt must be a non-empty string.');
  }

  // Token-like keys are never accepted; ignore if present in a hand-edited file.
  return {
    version: CONFIG_EXPORT_VERSION,
    app: CONFIG_EXPORT_APP,
    exportedAt: raw.exportedAt.trim(),
    settings: parseShareableSettings(raw.settings),
  };
}

export function fromImportPayload(raw: unknown, current: AppSettings): AppSettings {
  const payload = parseConfigExport(raw);
  return {
    ...current,
    ...payload.settings,
    // Personal / machine state is never overwritten by a shared config.
    launchAtLogin: current.launchAtLogin,
    onboardingDismissed: current.onboardingDismissed,
    // Channel webhook lives in the OS keychain; keep local channel prefs as-is.
    channel: current.channel,
    // Agent paths and commands are machine-specific; never overwrite on import.
    agent: current.agent,
  };
}

