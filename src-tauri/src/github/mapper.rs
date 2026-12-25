use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;

use crate::models::{
    CheckState, MergeStateStatus, PrCategory, PrItem, PrSnapshot, PrSummary, RateLimitInfo,
    ReviewDecision, ReviewerInfo,
};

const MAX_STORED_PRS: usize = 300;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawSnapshotData {
    pub viewer: Option<RawViewer>,
    pub rate_limit: Option<RawRateLimit>,
    pub authored: Option<RawSearch>,
    pub review_requested: Option<RawSearch>,
    pub team: Option<RawSearch>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawViewer {
    pub login: String,
    pub avatar_url: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawRateLimit {
    pub remaining: u32,
    pub limit: u32,
    pub reset_at: String,
}

#[derive(Debug, Deserialize)]
pub struct RawSearch {
    #[serde(default)]
    pub nodes: Vec<Option<RawPrNode>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawPrNode {
    pub id: Option<String>,
    pub number: Option<u64>,
    pub title: Option<String>,
    pub url: Option<String>,
    pub is_draft: Option<bool>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
    pub mergeable: Option<String>,
    pub merge_state_status: Option<String>,
    pub base_ref_name: Option<String>,
    pub head_ref_name: Option<String>,
    pub maintainer_can_modify: Option<bool>,
    pub head_repository_owner: Option<RawOwner>,
    pub review_decision: Option<String>,
    pub viewer_can_enable_auto_merge: Option<bool>,
    pub auto_merge_request: Option<RawAutoMergeRequest>,
    pub repository: Option<RawRepo>,
    pub author: Option<RawActor>,
    pub comments: Option<RawCount>,
    pub review_threads: Option<RawReviewThreads>,
    pub commits: Option<RawCommits>,
    pub latest_reviews: Option<RawReviews>,
    pub review_requests: Option<RawReviewRequests>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawAutoMergeRequest {
    pub enabled_at: Option<String>,
    pub merge_method: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawRepo {
    pub name_with_owner: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawActor {
    pub login: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawCount {
    pub total_count: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub struct RawOwner {
    pub login: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawReviewThreads {
    pub total_count: Option<u32>,
    #[serde(default)]
    pub nodes: Vec<Option<RawReviewThreadNode>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawReviewThreadNode {
    pub is_resolved: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct RawCommits {
    #[serde(default)]
    pub nodes: Vec<Option<RawCommitNode>>,
}

#[derive(Debug, Deserialize)]
pub struct RawCommitNode {
    pub commit: Option<RawCommit>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawCommit {
    pub status_check_rollup: Option<RawStatusRollup>,
}

#[derive(Debug, Deserialize)]
pub struct RawStatusRollup {
    pub state: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct RawReviews {
    #[serde(default)]
    pub nodes: Vec<Option<RawReviewNode>>,
}

#[derive(Debug, Deserialize)]
pub struct RawReviewNode {
    pub state: Option<String>,
    pub author: Option<RawActor>,
}

#[derive(Debug, Deserialize)]
pub struct RawReviewRequests {
    #[serde(default)]
    pub nodes: Vec<Option<RawReviewRequestNode>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawReviewRequestNode {
    pub requested_reviewer: Option<RawActor>,
}

fn map_check_state(node: &RawPrNode) -> CheckState {
    let state = node
        .commits
        .as_ref()
        .and_then(|c| c.nodes.first())
        .and_then(|n| n.as_ref())
        .and_then(|n| n.commit.as_ref())
        .and_then(|c| c.status_check_rollup.as_ref())
        .and_then(|s| s.state.as_deref());

    match state {
        Some("SUCCESS") => CheckState::Success,
        Some("FAILURE" | "ERROR") => CheckState::Failure,
        Some("PENDING" | "EXPECTED") => CheckState::Pending,
        _ => CheckState::Unknown,
    }
}

fn map_review_decision(raw: Option<&str>) -> ReviewDecision {
    match raw {
        Some("APPROVED") => ReviewDecision::Approved,
        Some("CHANGES_REQUESTED") => ReviewDecision::ChangesRequested,
        Some("REVIEW_REQUIRED") => ReviewDecision::ReviewRequired,
        _ => ReviewDecision::None,
    }
}

fn map_merge_state_status(raw: Option<&str>) -> MergeStateStatus {
    match raw {
        Some("CLEAN") => MergeStateStatus::Clean,
        Some("BEHIND") => MergeStateStatus::Behind,
        Some("DIRTY") => MergeStateStatus::Dirty,
        Some("BLOCKED") => MergeStateStatus::Blocked,
        Some("UNSTABLE") => MergeStateStatus::Unstable,
        Some("DRAFT") => MergeStateStatus::Draft,
        Some("HAS_HOOKS") => MergeStateStatus::HasHooks,
        _ => MergeStateStatus::Unknown,
    }
}

fn map_reviewers(node: &RawPrNode, author_login: &str) -> Vec<ReviewerInfo> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut reviewers: Vec<ReviewerInfo> = Vec::new();

    if let Some(reviews) = &node.latest_reviews {
        for rev in reviews.nodes.iter().flatten() {
            if let Some(actor) = &rev.author {
                let Some(login) = actor.login.as_ref() else {
                    continue;
                };
                if login == author_login || !seen.insert(login.clone()) {
                    continue;
                }
                let state = match rev.state.as_deref() {
                    Some("APPROVED") => "approved",
                    Some("CHANGES_REQUESTED") => "changes_requested",
                    Some("COMMENTED") => "commented",
                    _ => "pending",
                };
                reviewers.push(ReviewerInfo {
                    login: login.clone(),
                    avatar_url: actor.avatar_url.clone().unwrap_or_default(),
                    state: state.to_string(),
                });
            }
        }
    }

    if let Some(reqs) = &node.review_requests {
        for req in reqs.nodes.iter().flatten() {
            if let Some(actor) = &req.requested_reviewer {
                let Some(login) = actor.login.as_ref() else {
                    continue;
                };
                if login == author_login || !seen.insert(login.clone()) {
                    continue;
                }
                reviewers.push(ReviewerInfo {
                    login: login.clone(),
                    avatar_url: actor.avatar_url.clone().unwrap_or_default(),
                    state: "pending".to_string(),
                });
            }
        }
    }

    reviewers.truncate(6);
    reviewers
}

fn compute_attention(
    categories: &[PrCategory],
    check_state: &CheckState,
    review_decision: &ReviewDecision,
    has_conflicts: bool,
    is_draft: bool,
) -> (bool, Option<String>) {
    if is_draft {
        return (false, None);
    }

    let is_mine = categories.contains(&PrCategory::Authored);
    let is_review_req = categories.contains(&PrCategory::ReviewRequested);
    let is_team = categories.contains(&PrCategory::Team);

    if is_mine || is_team {
        if has_conflicts {
            return (true, Some("Merge conflict".into()));
        }
        if *check_state == CheckState::Failure {
            return (true, Some("Checks failed".into()));
        }
        if *review_decision == ReviewDecision::ChangesRequested {
            return (true, Some("Changes requested".into()));
        }
    }

    if is_review_req {
        return (true, Some("Review requested".into()));
    }

    (false, None)
}

fn map_node(node: RawPrNode, category: PrCategory, stale_cutoff: DateTime<Utc>) -> Option<PrItem> {
    let id = node.id.clone()?;
    let number = node.number?;
    let title = node.title.clone()?;
    let url = node.url.clone()?;
    let repo_full_name = node
        .repository
        .as_ref()
        .and_then(|r| r.name_with_owner.clone())
        .unwrap_or_default();
    let author_login = node
        .author
        .as_ref()
        .and_then(|a| a.login.clone())
        .unwrap_or_else(|| "ghost".to_string());
    let author_avatar_url = node
        .author
        .as_ref()
        .and_then(|a| a.avatar_url.clone())
        .unwrap_or_default();
    let is_draft = node.is_draft.unwrap_or(false);
    let created_at = node.created_at.clone().unwrap_or_default();
    let updated_at = node.updated_at.clone().unwrap_or_default();
    let has_conflicts = node.mergeable.as_deref() == Some("CONFLICTING")
        || node.merge_state_status.as_deref() == Some("DIRTY");
    let merge_state_status = map_merge_state_status(node.merge_state_status.as_deref());
    let base_ref_name = node
        .base_ref_name
        .clone()
        .unwrap_or_else(|| "main".to_string());
    let head_ref_name = node.head_ref_name.clone().unwrap_or_default();
    let head_repo_owner = node
        .head_repository_owner
        .as_ref()
        .and_then(|o| o.login.clone());
    let maintainer_can_modify = node.maintainer_can_modify.unwrap_or(false);
    let check_state = map_check_state(&node);
    let review_decision = map_review_decision(node.review_decision.as_deref());
    let comment_count = node
        .comments
        .as_ref()
        .and_then(|c| c.total_count)
        .unwrap_or(0)
        + node
            .review_threads
            .as_ref()
            .and_then(|c| c.total_count)
            .unwrap_or(0);
    let unresolved_thread_count = node
        .review_threads
        .as_ref()
        .map(|rt| {
            rt.nodes
                .iter()
                .flatten()
                .filter(|t| t.is_resolved == Some(false))
                .count() as u32
        })
        .unwrap_or(0);
    let reviewers = map_reviewers(&node, &author_login);

    let is_stale = DateTime::parse_from_rfc3339(&updated_at)
        .map(|dt| dt.with_timezone(&Utc) < stale_cutoff)
        .unwrap_or(false);

    let categories = vec![category];
    let (needs_attention, attention_reason) = compute_attention(
        &categories,
        &check_state,
        &review_decision,
        has_conflicts,
        is_draft,
    );
    let is_ready_to_merge = !is_draft
        && !has_conflicts
        && review_decision == ReviewDecision::Approved
        && (check_state == CheckState::Success || check_state == CheckState::Unknown);
    let auto_merge_enabled = node.auto_merge_request.is_some();
    let viewer_can_enable_auto_merge = node.viewer_can_enable_auto_merge.unwrap_or(false);

    Some(PrItem {
        id,
        number,
        title,
        url,
        repo_full_name,
        author_login,
        author_avatar_url,
        is_draft,
        created_at,
        updated_at,
        check_state,
        review_decision,
        has_conflicts,
        comment_count,
        reviewers,
        categories,
        needs_attention,
        attention_reason,
        is_ready_to_merge,
        is_stale,
        auto_merge_enabled,
        viewer_can_enable_auto_merge,
        unresolved_thread_count,
        merge_state_status,
        base_ref_name,
        head_ref_name,
        head_repo_owner,
        maintainer_can_modify,
    })
}

pub fn build_snapshot(
    data: RawSnapshotData,
    stale_days: u32,
    hide_drafts: bool,
    tracked_logins: &HashSet<String>,
    now: DateTime<Utc>,
) -> PrSnapshot {
    let stale_cutoff = now - Duration::days(i64::from(stale_days.max(1)));
    let viewer_lower = data
        .viewer
        .as_ref()
        .map(|v| v.login.to_lowercase())
        .unwrap_or_default();
    let mut by_id: HashMap<String, PrItem> = HashMap::new();

    let buckets = [
        (data.authored, PrCategory::Authored),
        (data.review_requested, PrCategory::ReviewRequested),
        (data.team, PrCategory::Team),
    ];

    for (search_opt, category) in buckets {
        if let Some(search) = search_opt {
            for node in search.nodes.into_iter().flatten() {
                if let Some(mut item) = map_node(node, category.clone(), stale_cutoff) {
                    if hide_drafts && item.is_draft {
                        continue;
                    }
                    if category == PrCategory::ReviewRequested && !tracked_logins.is_empty() {
                        let author_lower = item.author_login.to_lowercase();
                        if author_lower != viewer_lower && !tracked_logins.contains(&author_lower) {
                            continue;
                        }
                    }
                    // Ensure tracked authors are always tagged with Team category as well
                    if tracked_logins.contains(&item.author_login.to_lowercase())
                        && !item.categories.contains(&PrCategory::Team)
                    {
                        item.categories.push(PrCategory::Team);
                    }
                    if let Some(existing) = by_id.get_mut(&item.id) {
                        for cat in item.categories {
                            if !existing.categories.contains(&cat) {
                                existing.categories.push(cat);
                            }
                        }
                        let (needs, reason) = compute_attention(
                            &existing.categories,
                            &existing.check_state,
                            &existing.review_decision,
                            existing.has_conflicts,
                            existing.is_draft,
                        );
                        existing.needs_attention = needs;
                        existing.attention_reason = reason;
                    } else {
                        by_id.insert(item.id.clone(), item);
                    }
                }
            }
        }
    }

    let mut prs: Vec<PrItem> = by_id.into_values().collect();
    prs.sort_by(|a, b| {
        b.needs_attention
            .cmp(&a.needs_attention)
            .then_with(|| b.updated_at.cmp(&a.updated_at))
    });
    prs.truncate(MAX_STORED_PRS);

    let mut summary = PrSummary {
        total_unique: prs.len(),
        ..Default::default()
    };
    for pr in &prs {
        if pr.needs_attention {
            summary.needs_attention += 1;
        }
        if pr.is_ready_to_merge {
            summary.ready_to_merge += 1;
        }
        if pr.check_state == CheckState::Success {
            summary.checks_passed += 1;
        }
        if pr.check_state == CheckState::Pending
            || pr.review_decision == ReviewDecision::ReviewRequired
        {
            summary.pending += 1;
        }
        if pr.categories.contains(&PrCategory::Authored) {
            summary.my_open += 1;
        }
        if pr.categories.contains(&PrCategory::ReviewRequested) {
            summary.to_review += 1;
        }
        if pr.categories.contains(&PrCategory::Team) {
            summary.team_open += 1;
        }
    }

    let rate_limit = data.rate_limit.map(|r| RateLimitInfo {
        remaining: r.remaining,
        limit: r.limit,
        reset_at: r.reset_at,
    });

    PrSnapshot {
        viewer_login: data.viewer.as_ref().map(|v| v.login.clone()),
        viewer_avatar_url: data.viewer.as_ref().map(|v| v.avatar_url.clone()),
        prs,
        summary,
        rate_limit,
        updated_at: Some(now.to_rfc3339()),
        error: None,
        has_token: true,
        is_paused: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_pr(id: &str, check: &str, decision: &str) -> RawPrNode {
        RawPrNode {
            id: Some(id.into()),
            number: Some(42),
            title: Some("Fix bug".into()),
            url: Some("https://github.com/org/repo/pull/42".into()),
            is_draft: Some(false),
            created_at: Some("2026-12-19T10:00:00Z".into()),
            updated_at: Some("2026-12-20T09:00:00Z".into()),
            mergeable: Some("MERGEABLE".into()),
            merge_state_status: Some("CLEAN".into()),
            base_ref_name: Some("main".into()),
            head_ref_name: Some("feat/fix".into()),
            maintainer_can_modify: Some(true),
            head_repository_owner: Some(RawOwner {
                login: Some("org".into()),
            }),
            review_decision: Some(decision.into()),
            viewer_can_enable_auto_merge: Some(false),
            auto_merge_request: None,
            repository: Some(RawRepo {
                name_with_owner: Some("org/repo".into()),
            }),
            author: Some(RawActor {
                login: Some("alice".into()),
                avatar_url: Some("https://avatars.githubusercontent.com/u/1".into()),
            }),
            comments: Some(RawCount {
                total_count: Some(2),
            }),
            review_threads: Some(RawReviewThreads {
                total_count: Some(1),
                nodes: vec![Some(RawReviewThreadNode {
                    is_resolved: Some(false),
                })],
            }),
            commits: Some(RawCommits {
                nodes: vec![Some(RawCommitNode {
                    commit: Some(RawCommit {
                        status_check_rollup: Some(RawStatusRollup {
                            state: Some(check.into()),
                        }),
                    }),
                })],
            }),
            latest_reviews: None,
            review_requests: Some(RawReviewRequests {
                nodes: vec![Some(RawReviewRequestNode {
                    requested_reviewer: Some(RawActor {
                        login: None,
                        avatar_url: None,
                    }),
                })],
            }),
        }
    }

    #[test]
    fn deduplicates_and_computes_summary() {
        let now = DateTime::parse_from_rfc3339("2026-12-20T10:00:00Z")
            .unwrap()
            .with_timezone(&Utc);

        let data = RawSnapshotData {
            viewer: Some(RawViewer {
                login: "alice".into(),
                avatar_url: "https://avatars.githubusercontent.com/u/1".into(),
            }),
            rate_limit: Some(RawRateLimit {
                remaining: 4990,
                limit: 5000,
                reset_at: "2026-12-20T11:00:00Z".into(),
            }),
            authored: Some(RawSearch {
                nodes: vec![Some(sample_pr("PR_1", "FAILURE", "REVIEW_REQUIRED"))],
            }),
            review_requested: Some(RawSearch {
                nodes: vec![Some(sample_pr("PR_2", "SUCCESS", "APPROVED"))],
            }),
            team: Some(RawSearch {
                nodes: vec![Some(sample_pr("PR_1", "FAILURE", "REVIEW_REQUIRED"))],
            }),
        };

        let snap = build_snapshot(data, 3, false, &HashSet::new(), now);
        assert_eq!(snap.summary.total_unique, 2);
        assert_eq!(snap.summary.needs_attention, 2);
        assert_eq!(snap.summary.my_open, 1);
        assert_eq!(snap.summary.team_open, 1);
        assert_eq!(snap.summary.ready_to_merge, 1);
        let pr1 = snap.prs.iter().find(|p| p.id == "PR_1").unwrap();
        assert_eq!(pr1.comment_count, 3);
        assert_eq!(pr1.attention_reason.as_deref(), Some("Checks failed"));
    }
}
