import { describe, expect, it } from 'vitest';
import {
  fromImportPayload,
  parseConfigExport,
  toExportPayload,
  toShareableSettings,
} from './configTransfer';
import { DEFAULT_MESSAGE_TEMPLATE } from './channelMessage';
import type { AppSettings } from '@/types/pr';

const baseSettings: AppSettings = {
  graphqlUrl: 'https://api.github.com/graphql',
  trackedUsers: [
    {
      login: 'nsdilshan',
      name: 'N. S. Dilshan',
      avatarUrl: 'https://avatars.example/nsdilshan',
      enabled: true,
    },
  ],
  scopeFilters: ['pr-pulse', 'org:acme'],
  hideDrafts: false,
  staleDays: 3,
  refreshIntervalSecs: 900,
  notificationsEnabled: false,
  launchAtLogin: true,
  leanMode: false,
  theme: 'dark',
  onboardingDismissed: true,
  channel: {
    provider: 'ms_teams',
    channelName: '#reviews',
    messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
    enabled: true,
  },
  agent: {
    enabled: false,
    provider: 'cursor',
    executablePath: null,
    customArgs: [],
    repoMappings: [],
  },
};

describe('configTransfer', () => {
  it('exports shareable fields without personal machine preferences', () => {
    const payload = toExportPayload(baseSettings, '2026-03-21T12:00:00.000Z');

    expect(payload).toEqual({
      version: 1,
      app: 'pr-pulse',
      exportedAt: '2026-03-21T12:00:00.000Z',
      settings: {
        graphqlUrl: 'https://api.github.com/graphql',
        trackedUsers: baseSettings.trackedUsers,
        scopeFilters: ['pr-pulse', 'org:acme'],
        hideDrafts: false,
        staleDays: 3,
        refreshIntervalSecs: 900,
        notificationsEnabled: false,
        leanMode: false,
        theme: 'dark',
      },
    });
    expect(toShareableSettings(baseSettings)).not.toHaveProperty('launchAtLogin');
    expect(toShareableSettings(baseSettings)).not.toHaveProperty('onboardingDismissed');
    expect(JSON.stringify(payload)).not.toMatch(/token|pat|password|secret/i);
  });

  it('imports shareable settings while preserving personal fields', () => {
    const payload = toExportPayload(
      {
        ...baseSettings,
        graphqlUrl: 'https://github.acme.internal/api/graphql',
        trackedUsers: [{ login: 'sarah_m', name: null, avatarUrl: '', enabled: true }],
        scopeFilters: ['org:acme'],
        hideDrafts: true,
        staleDays: 5,
        refreshIntervalSecs: 300,
        notificationsEnabled: true,
        leanMode: true,
        theme: 'system',
        launchAtLogin: false,
        onboardingDismissed: false,
      },
      '2026-03-21T12:00:00.000Z',
    );

    const next = fromImportPayload(payload, baseSettings);

    expect(next).toEqual({
      ...baseSettings,
      graphqlUrl: 'https://github.acme.internal/api/graphql',
      trackedUsers: [{ login: 'sarah_m', name: null, avatarUrl: '', enabled: true }],
      scopeFilters: ['org:acme'],
      hideDrafts: true,
      staleDays: 5,
      refreshIntervalSecs: 300,
      notificationsEnabled: true,
      leanMode: true,
      theme: 'system',
      launchAtLogin: true,
      onboardingDismissed: true,
    });
  });

  it('rejects wrong app or unsupported version', () => {
    expect(() =>
      parseConfigExport({
        version: 1,
        app: 'other-app',
        exportedAt: '2026-03-21T12:00:00.000Z',
        settings: toShareableSettings(baseSettings),
      }),
    ).toThrow(/not a PR Pulse config export/i);

    expect(() =>
      parseConfigExport({
        version: 99,
        app: 'pr-pulse',
        exportedAt: '2026-03-21T12:00:00.000Z',
        settings: toShareableSettings(baseSettings),
      }),
    ).toThrow(/unsupported config version/i);
  });

  it('rejects missing or invalid settings fields', () => {
    expect(() =>
      parseConfigExport({
        version: 1,
        app: 'pr-pulse',
        exportedAt: '2026-03-21T12:00:00.000Z',
      }),
    ).toThrow(/settings object is required/i);

    expect(() =>
      parseConfigExport({
        version: 1,
        app: 'pr-pulse',
        exportedAt: '2026-03-21T12:00:00.000Z',
        settings: {
          ...toShareableSettings(baseSettings),
          trackedUsers: [{ name: 'missing login' }],
        },
      }),
    ).toThrow(/trackedUsers entries must include a login/i);

    expect(() =>
      parseConfigExport({
        version: 1,
        app: 'pr-pulse',
        exportedAt: '2026-03-21T12:00:00.000Z',
        settings: {
          ...toShareableSettings(baseSettings),
          theme: 'neon',
        },
      }),
    ).toThrow(/theme must be system, dark, or light/i);
  });

  it('ignores token-like keys if present in a hand-edited file', () => {
    const raw = {
      version: 1,
      app: 'pr-pulse',
      exportedAt: '2026-03-21T12:00:00.000Z',
      token: 'ghp_should_never_be_used',
      pat: 'secret',
      settings: {
        ...toShareableSettings(baseSettings),
        token: 'ghp_nested_should_never_be_used',
      },
    };

    const next = fromImportPayload(raw, {
      ...baseSettings,
      graphqlUrl: 'https://example.invalid/graphql',
    });

    expect(next.graphqlUrl).toBe(baseSettings.graphqlUrl);
    expect(next).not.toHaveProperty('token');
    expect(next).not.toHaveProperty('pat');
    expect(JSON.stringify(next)).not.toContain('ghp_');
  });
});
