import type { PrItem } from '@/types/pr';

export function formatRelativeTime(isoDate?: string | null, nowMs = Date.now()): string {
  if (!isoDate) return 'just now';
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'just now';

  const diffSecs = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSecs < 60) return 'just now';
  const mins = Math.floor(diffSecs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export function getGitHubWebBase(graphqlUrl: string): string {
  try {
    const u = new URL(graphqlUrl || 'https://api.github.com/graphql');
    if (u.hostname === 'api.github.com') {
      return 'https://github.com';
    }
    return `${u.protocol}//${u.host}`;
  } catch {
    return 'https://github.com';
  }
}

export function filterMyPrs(
  prs: PrItem[],
  filter: 'all' | 'failing' | 'ready' | 'to-review' | 'drafts',
): PrItem[] {
  return prs.filter((pr) => {
    const isMine = pr.categories.includes('authored');
    const isReview = pr.categories.includes('review_requested');

    switch (filter) {
      case 'failing':
        return isMine && (pr.checkState === 'failure' || pr.hasConflicts);
      case 'ready':
        return isMine && pr.isReadyToMerge;
      case 'to-review':
        return isReview;
      case 'drafts':
        return isMine && pr.isDraft;
      default:
        return isMine;
    }
  });
}

export function groupTeamPrCounts(prs: PrItem[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const pr of prs) {
    if (pr.categories.includes('team')) {
      counts[pr.authorLogin] = (counts[pr.authorLogin] ?? 0) + 1;
    }
  }
  return counts;
}
