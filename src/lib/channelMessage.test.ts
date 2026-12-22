import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MESSAGE_TEMPLATE,
  renderChannelMessage,
  toChannelPrRef,
} from './channelMessage';
import type { ChannelPrRef, PrItem } from '@/types/pr';

const samplePrs: ChannelPrRef[] = [
  {
    title: 'Fix login bug',
    number: 42,
    repoFullName: 'acme/app',
    url: 'https://github.com/acme/app/pull/42',
    authorLogin: 'alice',
  },
  {
    title: 'Add dark mode',
    number: 7,
    repoFullName: 'acme/ui',
    url: 'https://github.com/acme/ui/pull/7',
    authorLogin: 'bob',
  },
];

describe('renderChannelMessage', () => {
  it('renders the default template with a PR list', () => {
    const message = renderChannelMessage(DEFAULT_MESSAGE_TEMPLATE, samplePrs, 'shanaka');
    expect(message).toContain('👋 PR Review Request');
    expect(message).toContain('The following PR(s) are ready for review:');
    expect(message).toContain(
      '- [acme/app #42](https://github.com/acme/app/pull/42): Fix login bug',
    );
    expect(message).toContain(
      '- [acme/ui #7](https://github.com/acme/ui/pull/7): Add dark mode',
    );
    expect(message).toContain('Thanks!');
  });

  it('supports count and sender placeholders', () => {
    const message = renderChannelMessage(
      '{{sender}} requested review on {{count}} PR(s):\n{{pr_list}}',
      samplePrs,
      'shanaka',
    );
    expect(message.startsWith('shanaka requested review on 2 PR(s):')).toBe(true);
  });

  it('falls back when sender is missing', () => {
    const message = renderChannelMessage('From {{sender}}', [], null);
    expect(message).toBe('From someone');
  });
});

describe('toChannelPrRef', () => {
  it('maps PrItem fields', () => {
    const pr = {
      id: '1',
      number: 99,
      title: 'Ship it',
      url: 'https://github.com/acme/app/pull/99',
      repoFullName: 'acme/app',
      authorLogin: 'carol',
      authorAvatarUrl: '',
      isDraft: false,
      createdAt: '',
      updatedAt: '',
      checkState: 'success',
      reviewDecision: 'none',
      hasConflicts: false,
      commentCount: 0,
      reviewers: [],
      categories: ['authored'],
      needsAttention: false,
      isReadyToMerge: false,
      isStale: false,
      autoMergeEnabled: false,
      viewerCanEnableAutoMerge: false,
      unresolvedThreadCount: 0,
      mergeStateStatus: 'clean',
      baseRefName: 'main',
      headRefName: 'feat/ship',
      maintainerCanModify: true,
    } satisfies PrItem;

    expect(toChannelPrRef(pr)).toEqual({
      title: 'Ship it',
      number: 99,
      repoFullName: 'acme/app',
      url: 'https://github.com/acme/app/pull/99',
      authorLogin: 'carol',
    });
  });
});
