import type { AgentActionKind, AgentSettings, PrItem } from '@/types/pr';

export interface AgentButtonState {
  visible: boolean;
  primaryAction?: AgentActionKind;
  /** Extra actions for the dropdown; only set when the PR has both problems. */
  secondaryActions?: AgentActionKind[];
  disabled: boolean;
  disabledReason?: string;
  needsMapping: boolean;
  unresolvedCount: number;
}

/**
 * Auto-merge is a helper action: when the AI agent is enabled, hide it whenever
 * checks have failed or there are unresolved review threads so the agent action
 * takes precedence. When AI is not enabled, show it whenever eligible.
 */
export function shouldShowAutoMerge(pr: PrItem, agent?: AgentSettings): boolean {
  if (pr.autoMergeEnabled || !pr.viewerCanEnableAutoMerge) {
    return false;
  }
  if (agent?.enabled) {
    if (pr.checkState === 'failure') {
      return false;
    }
    if (pr.unresolvedThreadCount > 0) {
      return false;
    }
  }
  return true;
}

export function getAgentButtonState(pr: PrItem, agent?: AgentSettings): AgentButtonState {
  if (!agent?.enabled) {
    return { visible: false, disabled: false, needsMapping: false, unresolvedCount: 0 };
  }

  // Only show on the user's own authored PRs.
  if (!pr.categories.includes('authored')) {
    return { visible: false, disabled: false, needsMapping: false, unresolvedCount: 0 };
  }

  const hasCiFailure = pr.checkState === 'failure';
  const unresolvedCount = pr.unresolvedThreadCount ?? 0;
  const hasUnresolved = unresolvedCount > 0;

  if (!hasCiFailure && !hasUnresolved) {
    return { visible: false, disabled: false, needsMapping: false, unresolvedCount: 0 };
  }

  const primaryAction: AgentActionKind = hasCiFailure ? 'fix_ci' : 'address_comments';
  const secondaryActions: AgentActionKind[] | undefined =
    hasCiFailure && hasUnresolved
      ? ['address_comments', 'fix_ci_and_address_comments']
      : undefined;

  const isDirty = pr.hasConflicts || pr.mergeStateStatus === 'dirty';
  const base = pr.baseRefName || 'main';
  const targetRepo = pr.repoFullName.trim().toLowerCase();
  const hasMapping = agent.repoMappings.some(
    (m) => m.repoFullName.trim().toLowerCase() === targetRepo && m.localPath.trim().length > 0,
  );

  return {
    visible: true,
    primaryAction,
    secondaryActions,
    disabled: isDirty,
    disabledReason: isDirty ? `Conflicts with ${base}. Resolve them first.` : undefined,
    needsMapping: !hasMapping,
    unresolvedCount,
  };
}
