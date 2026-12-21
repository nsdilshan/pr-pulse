export type ThemeMode = 'system' | 'dark' | 'light';

export type ChannelProviderKind = 'ms_teams' | 'slack' | 'discord' | 'generic';

export interface ChannelSettings {
  provider: ChannelProviderKind;
  channelName: string;
  messageTemplate: string;
  enabled: boolean;
}

export interface ChannelPrRef {
  title: string;
  number: number;
  repoFullName: string;
  url: string;
  authorLogin: string;
}

export interface ChannelSendResult {
  ok: boolean;
  error?: string | null;
}

export interface TrackedUser {
  login: string;
  name?: string | null;
  avatarUrl: string;
  enabled: boolean;
}

export interface AppSettings {
  graphqlUrl: string;
  trackedUsers: TrackedUser[];
  scopeFilters: string[];
  hideDrafts: boolean;
  staleDays: number;
  refreshIntervalSecs: number;
  notificationsEnabled: boolean;
  launchAtLogin: boolean;
  leanMode: boolean;
  theme: ThemeMode;
  onboardingDismissed: boolean;
  channel: ChannelSettings;
}

export type CheckState = 'success' | 'failure' | 'pending' | 'unknown';
export type ReviewDecision = 'approved' | 'changes_requested' | 'review_required' | 'none';
export type PrCategory = 'authored' | 'review_requested' | 'team';

export interface ReviewerInfo {
  login: string;
  avatarUrl: string;
  state: 'approved' | 'changes_requested' | 'commented' | 'pending' | string;
}

export interface PrItem {
  id: string;
  number: number;
  title: string;
  url: string;
  repoFullName: string;
  authorLogin: string;
  authorAvatarUrl: string;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  checkState: CheckState;
  reviewDecision: ReviewDecision;
  hasConflicts: boolean;
  commentCount: number;
  reviewers: ReviewerInfo[];
  categories: PrCategory[];
  needsAttention: boolean;
  attentionReason?: string | null;
  isReadyToMerge: boolean;
  isStale: boolean;
  autoMergeEnabled: boolean;
  viewerCanEnableAutoMerge: boolean;
}

export interface PrSummary {
  needsAttention: number;
  readyToMerge: number;
  checksPassed: number;
  pending: number;
  teamOpen: number;
  myOpen: number;
  toReview: number;
  totalUnique: number;
}

export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetAt: string;
}

export interface PrSnapshot {
  viewerLogin?: string | null;
  viewerAvatarUrl?: string | null;
  prs: PrItem[];
  summary: PrSummary;
  rateLimit?: RateLimitInfo | null;
  updatedAt?: string | null;
  error?: string | null;
  hasToken: boolean;
  isPaused: boolean;
}

export interface ConnectionStatus {
  ok: boolean;
  login?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  rateLimit?: RateLimitInfo | null;
  error?: string | null;
}

export type ActiveTab = 'overview' | 'my-prs' | 'team';
