import { describe, expect, it } from 'vitest';
import { formatRelativeTime, getGitHubWebBase, groupTeamPrCounts } from './format';
import type { PrItem } from '@/types/pr';

const basePr: PrItem = {
  id: '1',
  number: 10,
  title: 'Test PR',
  url: 'https://github.com/org/repo/pull/10',
  repoFullName: 'org/repo',
  authorLogin: 'alex_dev',
  authorAvatarUrl: '',
  isDraft: false,
  createdAt: '2026-12-19T10:00:00Z',
  updatedAt: '2026-12-20T09:00:00Z',
  checkState: 'success',
  reviewDecision: 'approved',
  hasConflicts: false,
  commentCount: 2,
  reviewers: [],
  categories: ['team'],
  needsAttention: false,
  attentionReason: null,
  isReadyToMerge: true,
  isStale: false,
  autoMergeEnabled: false,
  viewerCanEnableAutoMerge: false,
  unresolvedThreadCount: 0,
  mergeStateStatus: 'clean',
  baseRefName: 'main',
  headRefName: 'feat/test',
  maintainerCanModify: true,
};

describe('format utilities', () => {
  it('formats relative timestamps cleanly', () => {
    const now = Date.parse('2026-12-20T10:00:00Z');
    expect(formatRelativeTime('2026-12-20T09:59:30Z', now)).toBe('just now');
    expect(formatRelativeTime('2026-12-20T09:45:00Z', now)).toBe('15m ago');
    expect(formatRelativeTime('2026-12-20T07:00:00Z', now)).toBe('3h ago');
    expect(formatRelativeTime('2026-12-19T08:00:00Z', now)).toBe('Yesterday');
    expect(formatRelativeTime('2026-12-16T08:00:00Z', now)).toBe('4d ago');
  });

  it('derives GitHub web base from GraphQL URL', () => {
    expect(getGitHubWebBase('https://api.github.com/graphql')).toBe('https://github.com');
    expect(getGitHubWebBase('https://github.acme.internal/api/graphql')).toBe(
      'https://github.acme.internal',
    );
  });

  it('counts team PRs per author', () => {
    const counts = groupTeamPrCounts([
      basePr,
      { ...basePr, id: '2', authorLogin: 'alex_dev' },
      { ...basePr, id: '3', authorLogin: 'sarah_m' },
    ]);
    expect(counts).toEqual({ alex_dev: 2, sarah_m: 1 });
  });
});
