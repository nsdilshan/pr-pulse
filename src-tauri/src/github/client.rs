use chrono::Utc;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::Duration;

use crate::github::mapper::{build_snapshot, RawRateLimit, RawSnapshotData};
use crate::github::queries::{
    build_search_queries, ENABLE_AUTO_MERGE_MUTATION, PR_SNAPSHOT_QUERY, USER_LOOKUP_QUERY,
    VIEWER_QUERY,
};
use crate::models::{AppSettings, ConnectionStatus, PrSnapshot, RateLimitInfo, TrackedUser};

#[derive(Clone)]
pub struct GitHubClient {
    http: Client,
}

#[derive(Debug, Serialize)]
struct GraphQlRequest<'a> {
    query: &'a str,
    variables: serde_json::Value,
}

#[derive(Debug, Deserialize)]
struct GraphQlResponse<T> {
    data: Option<T>,
    errors: Option<Vec<GraphQlError>>,
}

#[derive(Debug, Deserialize)]
struct GraphQlError {
    message: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ViewerResponse {
    viewer: Option<ViewerNode>,
    rate_limit: Option<RawRateLimit>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ViewerNode {
    login: String,
    name: Option<String>,
    avatar_url: String,
}

#[derive(Debug, Deserialize)]
struct UserLookupResponse {
    user: Option<ViewerNode>,
}

impl GitHubClient {
    pub fn new() -> Self {
        let http = Client::builder()
            .user_agent("pr-pulse-widget/0.1.0")
            .timeout(Duration::from_secs(20))
            .pool_max_idle_per_host(2)
            .build()
            .expect("Failed to build HTTP client");
        Self { http }
    }

    async fn post_graphql<T: for<'de> Deserialize<'de>>(
        &self,
        graphql_url: &str,
        token: &str,
        query: &str,
        variables: serde_json::Value,
    ) -> Result<(T, Option<String>), String> {
        let endpoint = if graphql_url.trim().is_empty() {
            "https://api.github.com/graphql"
        } else {
            graphql_url.trim()
        };

        let resp = self
            .http
            .post(endpoint)
            .bearer_auth(token.trim())
            .header("Accept", "application/vnd.github+json")
            .json(&GraphQlRequest { query, variables })
            .send()
            .await
            .map_err(|e| format!("Network error contacting GitHub: {e}"))?;

        let status = resp.status();
        if status.as_u16() == 401 {
            return Err("Invalid or expired Personal Access Token (HTTP 401).".into());
        }
        if status.as_u16() == 403 {
            return Err(
                "GitHub API access forbidden or rate-limited (HTTP 403). Check token scopes or SAML SSO."
                    .into(),
            );
        }
        if !status.is_success() {
            return Err(format!("GitHub API returned HTTP {status}."));
        }

        let body_text = resp
            .text()
            .await
            .map_err(|e| format!("Failed to read GitHub response body: {e}"))?;

        let parsed: GraphQlResponse<T> = serde_json::from_str(&body_text)
            .map_err(|e| format!("Failed to parse GitHub GraphQL response: {e}"))?;

        let warning = parsed.errors.and_then(|errs| {
            if errs.is_empty() {
                None
            } else {
                Some(
                    errs.into_iter()
                        .map(|e| e.message)
                        .collect::<Vec<_>>()
                        .join("; "),
                )
            }
        });

        if let Some(data) = parsed.data {
            return Ok((data, warning));
        }

        if let Some(msg) = warning {
            return Err(format!("GitHub GraphQL error: {msg}"));
        }

        Err("Empty response from GitHub GraphQL API.".into())
    }

    pub async fn test_connection(&self, graphql_url: &str, token: &str) -> ConnectionStatus {
        match self
            .post_graphql::<ViewerResponse>(graphql_url, token, VIEWER_QUERY, json!({}))
            .await
        {
            Ok((res, warning)) => {
                let rate_limit = res.rate_limit.map(|r| RateLimitInfo {
                    remaining: r.remaining,
                    limit: r.limit,
                    reset_at: r.reset_at,
                });
                if let Some(viewer) = res.viewer {
                    ConnectionStatus {
                        ok: true,
                        login: Some(viewer.login),
                        name: viewer.name,
                        avatar_url: Some(viewer.avatar_url),
                        rate_limit,
                        error: warning,
                    }
                } else {
                    ConnectionStatus {
                        ok: false,
                        login: None,
                        name: None,
                        avatar_url: None,
                        rate_limit,
                        error: warning
                            .or_else(|| Some("Could not resolve authenticated viewer.".into())),
                    }
                }
            }
            Err(err) => ConnectionStatus {
                ok: false,
                login: None,
                name: None,
                avatar_url: None,
                rate_limit: None,
                error: Some(err),
            },
        }
    }

    pub async fn lookup_user(
        &self,
        graphql_url: &str,
        token: &str,
        login: &str,
    ) -> Result<TrackedUser, String> {
        let clean = login.trim().trim_start_matches('@');
        if clean.is_empty() {
            return Err("Username cannot be empty.".into());
        }
        let (res, warning): (UserLookupResponse, Option<String>) = self
            .post_graphql(
                graphql_url,
                token,
                USER_LOOKUP_QUERY,
                json!({ "login": clean }),
            )
            .await?;

        let user = res.user.ok_or_else(|| {
            warning.unwrap_or_else(|| format!("GitHub user '@{clean}' not found."))
        })?;

        Ok(TrackedUser {
            login: user.login,
            name: user.name,
            avatar_url: user.avatar_url,
            enabled: true,
        })
    }

    pub async fn fetch_snapshot(
        &self,
        settings: &AppSettings,
        token: &str,
    ) -> Result<PrSnapshot, String> {
        let (authored, review, team, include_team) = build_search_queries(settings);
        let (raw, warning): (RawSnapshotData, Option<String>) = self
            .post_graphql(
                &settings.graphql_url,
                token,
                PR_SNAPSHOT_QUERY,
                json!({
                    "authoredQuery": authored,
                    "reviewQuery": review,
                    "teamQuery": team,
                    "includeTeam": include_team,
                }),
            )
            .await?;

        let tracked_logins: std::collections::HashSet<String> = settings
            .tracked_users
            .iter()
            .filter(|u| u.enabled && !u.login.trim().is_empty())
            .map(|u| u.login.trim().to_lowercase())
            .collect();

        let mut snap = build_snapshot(
            raw,
            settings.stale_days,
            settings.hide_drafts,
            &tracked_logins,
            Utc::now(),
        );
        snap.error = warning;
        Ok(snap)
    }

    /// Enables GitHub auto-merge with squash for the given pull request node id.
    pub async fn enable_auto_merge(
        &self,
        graphql_url: &str,
        token: &str,
        pull_request_id: &str,
    ) -> Result<(), String> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct EnableAutoMergeResponse {
            enable_pull_request_auto_merge: Option<EnableAutoMergePayload>,
        }

        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct EnableAutoMergePayload {
            pull_request: Option<EnableAutoMergePr>,
        }

        #[derive(Deserialize)]
        struct EnableAutoMergePr {
            id: Option<String>,
        }

        let (res, warning): (EnableAutoMergeResponse, Option<String>) = self
            .post_graphql(
                graphql_url,
                token,
                ENABLE_AUTO_MERGE_MUTATION,
                json!({
                    "pullRequestId": pull_request_id,
                    "mergeMethod": "SQUASH",
                }),
            )
            .await?;

        let pr = res
            .enable_pull_request_auto_merge
            .and_then(|p| p.pull_request);

        match pr.and_then(|p| p.id) {
            Some(_) => Ok(()),
            None => Err(warning.unwrap_or_else(|| {
                "GitHub did not confirm auto-merge was enabled. Check repo settings and token scopes."
                    .into()
            })),
        }
    }
}

impl Default for GitHubClient {
    fn default() -> Self {
        Self::new()
    }
}
