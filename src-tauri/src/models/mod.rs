use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    System,
    #[default]
    Dark,
    Light,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TrackedUser {
    pub login: String,
    pub name: Option<String>,
    pub avatar_url: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

fn default_true() -> bool {
    true
}

fn default_graphql_url() -> String {
    "https://api.github.com/graphql".to_string()
}

fn default_refresh_interval() -> u64 {
    120
}

fn default_stale_days() -> u32 {
    3
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum ChannelProviderKind {
    #[default]
    MsTeams,
    Slack,
    Discord,
    Generic,
}

pub fn default_message_template() -> String {
    [
        "👋 PR Review Request",
        "",
        "Hi team,",
        "",
        "The following PR(s) are ready for review:",
        "",
        "{{pr_list}}",
        "",
        "Please take a look when you get a chance and share your feedback.",
        "",
        "Thanks!",
    ]
    .join("\n")
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelSettings {
    #[serde(default)]
    pub provider: ChannelProviderKind,
    #[serde(default)]
    pub channel_name: String,
    #[serde(default = "default_message_template")]
    pub message_template: String,
    #[serde(default)]
    pub enabled: bool,
}

impl Default for ChannelSettings {
    fn default() -> Self {
        Self {
            provider: ChannelProviderKind::MsTeams,
            channel_name: String::new(),
            message_template: default_message_template(),
            enabled: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelPrRef {
    pub title: String,
    pub number: u64,
    pub repo_full_name: String,
    pub url: String,
    pub author_login: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelSendResult {
    pub ok: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum AgentProviderKind {
    #[default]
    Cursor,
    ClaudeCode,
    Codex,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AgentActionKind {
    FixCi,
    AddressComments,
    FixCiAndAddressComments,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AgentInstructionFile {
    Common,
    FixCi,
    AddressComments,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRepoMapping {
    pub repo_full_name: String,
    pub local_path: String,
    #[serde(default)]
    pub extra_instructions_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AgentSettings {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub provider: AgentProviderKind,
    #[serde(default)]
    pub executable_path: Option<String>,
    #[serde(default)]
    pub custom_args: Vec<String>,
    #[serde(default)]
    pub repo_mappings: Vec<AgentRepoMapping>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum MergeStateStatus {
    Clean,
    Behind,
    Dirty,
    Blocked,
    Unstable,
    Draft,
    HasHooks,
    #[default]
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentCliCheckResult {
    pub ok: bool,
    pub executable: String,
    pub version: Option<String>,
    pub git_ok: bool,
    pub gh_ok: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPreflightResult {
    pub can_proceed: bool,
    pub merge_state_status: MergeStateStatus,
    pub base_ref_name: String,
    pub head_ref_name: String,
    pub mapping_ok: bool,
    pub cli_ok: bool,
    pub is_fork: bool,
    pub can_push: bool,
    pub summary: String,
    pub warnings: Vec<String>,
    pub blocking_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRunResult {
    pub pr_id: String,
    pub action: AgentActionKind,
    pub state: String,
    pub message: String,
    pub worktree_path: Option<String>,
    pub conflicting_files: Vec<String>,
    pub launched_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default = "default_graphql_url")]
    pub graphql_url: String,
    #[serde(default)]
    pub tracked_users: Vec<TrackedUser>,
    #[serde(default)]
    pub scope_filters: Vec<String>,
    #[serde(default = "default_true")]
    pub hide_drafts: bool,
    #[serde(default = "default_stale_days")]
    pub stale_days: u32,
    #[serde(default = "default_refresh_interval")]
    pub refresh_interval_secs: u64,
    #[serde(default = "default_true")]
    pub notifications_enabled: bool,
    #[serde(default = "default_true")]
    pub launch_at_login: bool,
    #[serde(default)]
    pub lean_mode: bool,
    #[serde(default)]
    pub theme: ThemeMode,
    #[serde(default)]
    pub onboarding_dismissed: bool,
    #[serde(default)]
    pub channel: ChannelSettings,
    #[serde(default)]
    pub agent: AgentSettings,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            graphql_url: default_graphql_url(),
            tracked_users: Vec::new(),
            scope_filters: Vec::new(),
            hide_drafts: true,
            stale_days: default_stale_days(),
            refresh_interval_secs: default_refresh_interval(),
            notifications_enabled: true,
            launch_at_login: true,
            lean_mode: false,
            theme: ThemeMode::Dark,
            onboarding_dismissed: false,
            channel: ChannelSettings::default(),
            agent: AgentSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CheckState {
    Success,
    Failure,
    Pending,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ReviewDecision {
    Approved,
    ChangesRequested,
    ReviewRequired,
    None,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ReviewerInfo {
    pub login: String,
    pub avatar_url: String,
    /// approved | changes_requested | commented | pending
    pub state: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PrCategory {
    Authored,
    ReviewRequested,
    Team,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrItem {
    pub id: String,
    pub number: u64,
    pub title: String,
    pub url: String,
    pub repo_full_name: String,
    pub author_login: String,
    pub author_avatar_url: String,
    pub is_draft: bool,
    pub created_at: String,
    pub updated_at: String,
    pub check_state: CheckState,
    pub review_decision: ReviewDecision,
    pub has_conflicts: bool,
    pub comment_count: u32,
    pub reviewers: Vec<ReviewerInfo>,
    pub categories: Vec<PrCategory>,
    pub needs_attention: bool,
    pub attention_reason: Option<String>,
    pub is_ready_to_merge: bool,
    pub is_stale: bool,
    #[serde(default)]
    pub auto_merge_enabled: bool,
    #[serde(default)]
    pub viewer_can_enable_auto_merge: bool,
    #[serde(default)]
    pub unresolved_thread_count: u32,
    #[serde(default)]
    pub merge_state_status: MergeStateStatus,
    #[serde(default)]
    pub base_ref_name: String,
    #[serde(default)]
    pub head_ref_name: String,
    #[serde(default)]
    pub head_repo_owner: Option<String>,
    #[serde(default)]
    pub maintainer_can_modify: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PrSummary {
    pub needs_attention: usize,
    pub ready_to_merge: usize,
    pub checks_passed: usize,
    pub pending: usize,
    pub team_open: usize,
    pub my_open: usize,
    pub to_review: usize,
    pub total_unique: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RateLimitInfo {
    pub remaining: u32,
    pub limit: u32,
    pub reset_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PrSnapshot {
    pub viewer_login: Option<String>,
    pub viewer_avatar_url: Option<String>,
    pub prs: Vec<PrItem>,
    pub summary: PrSummary,
    pub rate_limit: Option<RateLimitInfo>,
    pub updated_at: Option<String>,
    pub error: Option<String>,
    pub has_token: bool,
    pub is_paused: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionStatus {
    pub ok: bool,
    pub login: Option<String>,
    pub name: Option<String>,
    pub avatar_url: Option<String>,
    pub rate_limit: Option<RateLimitInfo>,
    pub error: Option<String>,
}
