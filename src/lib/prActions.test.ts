import { describe, expect, it } from 'vitest';
import { getAgentButtonState, shouldShowAutoMerge } from './prActions';
import type { AgentSettings, PrItem } from '@/types/pr';

function makePr(overrides: Partial<PrItem> = {}): PrItem {
  return {
    id: 'PR_1',
    number: 42,
    title: 'Fix bug',
    url: 'https://github.com/acme/app/pull/42',
    repoFullName: 'acme/app',
    authorLogin: 'alice',
    authorAvatarUrl: '',
    isDraft: false,
    createdAt: '2026-12-19T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
    checkState: 'success',
    reviewDecision: 'approved',
    hasConflicts: false,
    commentCount: 0,
    reviewers: [],
    categories: ['authored'],
    needsAttention: false,
    isReadyToMerge: true,
    isStale: false,
    autoMergeEnabled: false,
    viewerCanEnableAutoMerge: true,
    unresolvedThreadCount: 0,
    mergeStateStatus: 'clean',
    baseRefName: 'main',
    headRefName: 'feat/fix',
    headRepoOwner: 'acme',
    maintainerCanModify: true,
    ...overrides,
  };
}

const enabledAgent: AgentSettings = {
  enabled: true,
  provider: 'cursor',
  executablePath: null,
  customArgs: [],
  repoMappings: [{ repoFullName: 'acme/app', localPath: '/repos/app' }],
};

describe('shouldShowAutoMerge', () => {
  it('shows on clean and pending PRs when eligible', () => {
    expect(shouldShowAutoMerge(makePr())).toBe(true);
    expect(shouldShowAutoMerge(makePr({ checkState: 'pending' }))).toBe(true);
  });

  it('hides when AI is enabled and checks failed or unresolved threads exist', () => {
    expect(shouldShowAutoMerge(makePr({ checkState: 'failure' }), enabledAgent)).toBe(false);
    expect(shouldShowAutoMerge(makePr({ unresolvedThreadCount: 2 }), enabledAgent)).toBe(false);
    expect(
      shouldShowAutoMerge(makePr({ checkState: 'failure', unresolvedThreadCount: 1 }), enabledAgent),
    ).toBe(false);
  });

  it('shows when AI is not enabled even if checks failed or unresolved threads exist', () => {
    const disabledAgent: AgentSettings = { ...enabledAgent, enabled: false };
    expect(shouldShowAutoMerge(makePr({ checkState: 'failure' }))).toBe(true);
    expect(shouldShowAutoMerge(makePr({ unresolvedThreadCount: 2 }), disabledAgent)).toBe(true);
    expect(
      shouldShowAutoMerge(
        makePr({ checkState: 'failure', unresolvedThreadCount: 1 }),
        disabledAgent,
      ),
    ).toBe(true);
  });

  it('stays visible when comments exist but all threads are resolved', () => {
    expect(
      shouldShowAutoMerge(makePr({ commentCount: 37, unresolvedThreadCount: 0 }), enabledAgent),
    ).toBe(true);
  });
});

describe('getAgentButtonState', () => {
  it('hides on teammates PRs and clean PRs', () => {
    expect(
      getAgentButtonState(makePr({ categories: ['team'], checkState: 'failure' }), enabledAgent)
        .visible,
    ).toBe(false);
    expect(getAgentButtonState(makePr(), enabledAgent).visible).toBe(false);
  });

  it('shows Fix CI on failure, Address on unresolved, and both when both exist', () => {
    const ciOnly = getAgentButtonState(makePr({ checkState: 'failure' }), enabledAgent);
    expect(ciOnly.visible).toBe(true);
    expect(ciOnly.primaryAction).toBe('fix_ci');
    expect(ciOnly.secondaryActions).toBeUndefined();

    const commentsOnly = getAgentButtonState(makePr({ unresolvedThreadCount: 3 }), enabledAgent);
    expect(commentsOnly.visible).toBe(true);
    expect(commentsOnly.primaryAction).toBe('address_comments');
    expect(commentsOnly.unresolvedCount).toBe(3);

    const both = getAgentButtonState(
      makePr({ checkState: 'failure', unresolvedThreadCount: 2 }),
      enabledAgent,
    );
    expect(both.primaryAction).toBe('fix_ci');
    expect(both.secondaryActions).toEqual(['address_comments', 'fix_ci_and_address_comments']);
  });

  it('disables button on dirty merge status', () => {
    const dirty = getAgentButtonState(
      makePr({ checkState: 'failure', mergeStateStatus: 'dirty' }),
      enabledAgent,
    );
    expect(dirty.visible).toBe(true);
    expect(dirty.disabled).toBe(true);
    expect(dirty.disabledReason).toContain('Conflicts with main');
  });
});
