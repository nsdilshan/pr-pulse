use crate::models::AppSettings;

pub const VIEWER_QUERY: &str = r#"
query ViewerStatus {
  viewer {
    login
    name
    avatarUrl(size: 64)
  }
  rateLimit {
    remaining
    limit
    resetAt
  }
}
"#;

pub const USER_LOOKUP_QUERY: &str = r#"
query LookupUser($login: String!) {
  user(login: $login) {
    login
    name
    avatarUrl(size: 64)
  }
}
"#;

pub const PR_SNAPSHOT_QUERY: &str = r#"
query PrSnapshot(
  $authoredQuery: String!
  $reviewQuery: String!
  $teamQuery: String!
  $includeTeam: Boolean!
) {
  viewer {
    login
    avatarUrl(size: 64)
  }
  rateLimit {
    remaining
    limit
    resetAt
  }
  authored: search(query: $authoredQuery, type: ISSUE, first: 50) {
    nodes {
      ...PrFields
    }
  }
  reviewRequested: search(query: $reviewQuery, type: ISSUE, first: 50) {
    nodes {
      ...PrFields
    }
  }
  team: search(query: $teamQuery, type: ISSUE, first: 50) @include(if: $includeTeam) {
    nodes {
      ...PrFields
    }
  }
}

fragment PrFields on PullRequest {
  id
  number
  title
  url
  isDraft
  createdAt
  updatedAt
  mergeable
  mergeStateStatus
  baseRefName
  headRefName
  maintainerCanModify
  headRepositoryOwner {
    login
  }
  reviewDecision
  viewerCanEnableAutoMerge
  autoMergeRequest {
    enabledAt
    mergeMethod
  }
  repository {
    nameWithOwner
  }
  author {
    login
    avatarUrl(size: 48)
  }
  comments {
    totalCount
  }
  reviewThreads(first: 100) {
    totalCount
    nodes {
      isResolved
    }
  }
  commits(last: 1) {
    nodes {
      commit {
        statusCheckRollup {
          state
        }
      }
    }
  }
  latestReviews(first: 10) {
    nodes {
      state
      author {
        login
        avatarUrl(size: 48)
      }
    }
  }
  reviewRequests(first: 10) {
    nodes {
      requestedReviewer {
        ... on User {
          login
          avatarUrl(size: 48)
        }
      }
    }
  }
}
"#;

pub const ENABLE_AUTO_MERGE_MUTATION: &str = r#"
mutation EnablePullRequestAutoMerge($pullRequestId: ID!, $mergeMethod: PullRequestMergeMethod!) {
  enablePullRequestAutoMerge(input: {
    pullRequestId: $pullRequestId
    mergeMethod: $mergeMethod
  }) {
    pullRequest {
      id
      viewerCanEnableAutoMerge
      autoMergeRequest {
        enabledAt
        mergeMethod
      }
    }
  }
}
"#;

pub fn build_scope_qualifiers(settings: &AppSettings) -> String {
    let mut parts: Vec<String> = Vec::new();
    for raw in &settings.scope_filters {
        let trimmed = raw
            .trim()
            .trim_start_matches("https://github.com/")
            .trim_start_matches("http://github.com/")
            .trim_end_matches('/');
        if trimmed.is_empty() {
            continue;
        }
        if trimmed.starts_with("org:")
            || trimmed.starts_with("repo:")
            || trimmed.starts_with("user:")
        {
            parts.push(trimmed.to_string());
        } else if trimmed.contains('/') {
            let repo_path: String = trimmed.split('/').take(2).collect::<Vec<_>>().join("/");
            parts.push(format!("repo:{repo_path}"));
        } else {
            parts.push(format!("org:{trimmed}"));
        }
    }
    if settings.hide_drafts {
        parts.push("-is:draft".to_string());
    }
    parts.join(" ")
}

pub fn build_search_queries(settings: &AppSettings) -> (String, String, String, bool) {
    let scope = build_scope_qualifiers(settings);
    let suffix = if scope.is_empty() {
        String::new()
    } else {
        format!(" {scope}")
    };

    let authored = format!("is:pr is:open author:@me sort:updated-desc{suffix}");
    let review_requested =
        format!("is:pr is:open user-review-requested:@me -author:@me sort:updated-desc{suffix}");

    let enabled_users: Vec<String> = settings
        .tracked_users
        .iter()
        .filter(|u| u.enabled && !u.login.trim().is_empty())
        .map(|u| format!("author:{}", u.login.trim()))
        .collect();

    if enabled_users.is_empty() {
        (authored, review_requested, String::new(), false)
    } else {
        // GitHub issue/PR search ORs repeated space-separated author: qualifiers natively.
        let authors = enabled_users.join(" ");
        let team = format!("is:pr is:open {authors} sort:updated-desc{suffix}");
        (authored, review_requested, team, true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::TrackedUser;

    #[test]
    fn builds_scoped_queries_with_org_and_repo() {
        let settings = AppSettings {
            scope_filters: vec![
                "microsoft".into(),
                "acme/web-app".into(),
                "org:github".into(),
            ],
            hide_drafts: true,
            tracked_users: vec![
                TrackedUser {
                    login: "alex_dev".into(),
                    name: None,
                    avatar_url: String::new(),
                    enabled: true,
                },
                TrackedUser {
                    login: "disabled_user".into(),
                    name: None,
                    avatar_url: String::new(),
                    enabled: false,
                },
            ],
            ..AppSettings::default()
        };

        let (authored, review, team, include_team) = build_search_queries(&settings);
        assert!(include_team);
        assert!(authored.contains("org:microsoft repo:acme/web-app org:github -is:draft"));
        assert!(review.contains("user-review-requested:@me"));
        assert!(team.contains("author:alex_dev"));
        assert!(!team.contains("disabled_user"));
    }
}
