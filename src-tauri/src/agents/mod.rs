pub mod executable;
pub mod git;
pub mod instructions;

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::config::secrets;
use crate::models::{
    AgentActionKind, AgentCliCheckResult, AgentPreflightResult, AgentProviderKind,
    AgentRepoMapping, AgentRunResult, AgentSettings, AppSettings, MergeStateStatus, PrCategory,
    PrItem,
};

pub struct ProviderPreset {
    pub id: &'static str,
    pub display_name: &'static str,
    pub default_executable: &'static str,
    pub api_key_env: Option<&'static str>,
}

pub fn preset_for(provider: &AgentProviderKind) -> ProviderPreset {
    match provider {
        AgentProviderKind::Cursor => ProviderPreset {
            id: "cursor",
            display_name: "Cursor",
            default_executable: "agent",
            api_key_env: Some("CURSOR_API_KEY"),
        },
        AgentProviderKind::ClaudeCode => ProviderPreset {
            id: "claude_code",
            display_name: "Claude Code",
            default_executable: "claude",
            api_key_env: Some("ANTHROPIC_API_KEY"),
        },
        AgentProviderKind::Codex => ProviderPreset {
            id: "codex",
            display_name: "Codex",
            default_executable: "codex",
            api_key_env: Some("OPENAI_API_KEY"),
        },
        AgentProviderKind::Custom => ProviderPreset {
            id: "custom",
            display_name: "Custom",
            default_executable: "",
            api_key_env: None,
        },
    }
}

pub fn resolve_executable(settings: &AgentSettings) -> String {
    if let Some(custom) = settings
        .executable_path
        .as_deref()
        // "Copy as path" in Windows Explorer wraps the path in quotes.
        .map(|s| s.trim().trim_matches('"'))
        .filter(|s| !s.is_empty())
    {
        return custom.to_string();
    }
    preset_for(&settings.provider)
        .default_executable
        .to_string()
}

pub fn build_provider_args(
    settings: &AgentSettings,
    prompt_file: &Path,
) -> Result<Vec<String>, String> {
    let prompt_path = prompt_file.to_string_lossy().to_string();
    let short_prompt = format!(
        "Read and follow all instructions in {prompt_path}. Ask before pushing any commits."
    );

    match settings.provider {
        AgentProviderKind::Cursor | AgentProviderKind::ClaudeCode | AgentProviderKind::Codex => {
            Ok(vec![short_prompt])
        }
        AgentProviderKind::Custom => {
            if settings.custom_args.is_empty() {
                return Ok(vec![short_prompt]);
            }
            Ok(settings
                .custom_args
                .iter()
                .map(|arg| {
                    arg.replace("{{prompt_file}}", &prompt_path)
                        .replace("{{prompt}}", &short_prompt)
                })
                .collect())
        }
    }
}

pub fn find_repo_mapping<'a>(
    settings: &'a AgentSettings,
    repo_full_name: &str,
) -> Option<&'a AgentRepoMapping> {
    let target = repo_full_name.trim().to_lowercase();
    settings
        .repo_mappings
        .iter()
        .find(|m| m.repo_full_name.trim().to_lowercase() == target)
}

fn check_binary_version(binary: &str, args: &[&str]) -> Result<String, String> {
    let path = executable::find(binary).ok_or_else(|| {
        format!(
            "'{binary}' was not found. Install it, or set the full path in Executable override."
        )
    })?;
    let output = executable::hidden_command(&path)
        .args(args)
        .output()
        .map_err(|e| format!("'{binary}' not found or failed to start: {e}"))?;
    if output.status.success() {
        let out = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Ok(if !out.is_empty() { out } else { err })
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if err.is_empty() {
            format!("'{binary}' exited with {}", output.status)
        } else {
            err
        })
    }
}

pub fn check_agent_cli(settings: &AgentSettings) -> AgentCliCheckResult {
    let executable = resolve_executable(settings);
    let git_ok = check_binary_version("git", &["--version"]).is_ok();
    let gh_ok = check_binary_version("gh", &["auth", "status"]).is_ok();

    if executable.is_empty() {
        return AgentCliCheckResult {
            ok: false,
            executable,
            version: None,
            git_ok,
            gh_ok,
            error: Some("No executable configured for this provider.".into()),
        };
    }

    match check_binary_version(&executable, &["--version"]) {
        Ok(ver) => AgentCliCheckResult {
            ok: true,
            executable,
            version: Some(ver.lines().next().unwrap_or(&ver).to_string()),
            git_ok,
            gh_ok,
            error: None,
        },
        Err(err) => AgentCliCheckResult {
            ok: false,
            executable,
            version: None,
            git_ok,
            gh_ok,
            error: Some(err),
        },
    }
}

pub fn preflight_pr(
    pr: &PrItem,
    settings: &AppSettings,
    viewer_login: Option<&str>,
) -> AgentPreflightResult {
    let preset = preset_for(&settings.agent.provider);
    let base = if pr.base_ref_name.trim().is_empty() {
        "main".to_string()
    } else {
        pr.base_ref_name.clone()
    };
    let head = pr.head_ref_name.clone();

    let mut warnings = Vec::new();
    let mut blocking_reason: Option<String> = None;

    if !pr.categories.contains(&PrCategory::Authored) {
        blocking_reason = Some("Agent actions are restricted to your own authored PRs.".into());
    }

    let repo_owner = pr
        .repo_full_name
        .split('/')
        .next()
        .unwrap_or("")
        .to_lowercase();
    let head_owner = pr
        .head_repo_owner
        .as_deref()
        .unwrap_or(&repo_owner)
        .to_lowercase();
    let is_fork = !head_owner.is_empty() && head_owner != repo_owner;
    let viewer_is_head_owner = viewer_login
        .map(|v| v.to_lowercase() == head_owner)
        .unwrap_or(false);
    let can_push = !is_fork || viewer_is_head_owner || pr.maintainer_can_modify;

    if is_fork && !can_push {
        blocking_reason.get_or_insert_with(|| {
            "This fork PR does not allow maintainer edits, so pushing fixes would fail.".into()
        });
    }

    if pr.has_conflicts || pr.merge_state_status == MergeStateStatus::Dirty {
        blocking_reason.get_or_insert_with(|| {
            format!("Conflicts with {base}. Resolve them before running an agent.")
        });
    }

    let mapping = find_repo_mapping(&settings.agent, &pr.repo_full_name);
    let mapping_ok = match mapping {
        Some(m) => {
            match git::validate_repo_remote(
                Path::new(&m.local_path),
                &pr.repo_full_name,
                &settings.graphql_url,
            ) {
                Ok(()) => true,
                Err(err) => {
                    blocking_reason.get_or_insert(err);
                    false
                }
            }
        }
        None => {
            blocking_reason.get_or_insert_with(|| {
                format!(
                    "No local folder mapped for {}. Configure it in Settings → AI Agent.",
                    pr.repo_full_name
                )
            });
            false
        }
    };

    let cli = check_agent_cli(&settings.agent);
    if !cli.git_ok {
        blocking_reason.get_or_insert_with(|| "git was not found on PATH.".into());
    }
    if !cli.ok {
        blocking_reason.get_or_insert_with(|| {
            cli.error
                .unwrap_or_else(|| format!("{} CLI is not available.", preset.display_name))
        });
    }
    if !cli.gh_ok {
        warnings.push(
            "gh CLI is not authenticated; the agent may not be able to read CI logs or comments."
                .into(),
        );
    }

    let summary = match pr.merge_state_status {
        MergeStateStatus::Behind => format!(
            "Branch `{head}` is behind `{base}`. PR Pulse will fetch, merge `{base}` into a separate worktree, then open {} in a terminal. Nothing will be pushed.",
            preset.display_name
        ),
        MergeStateStatus::Dirty => format!(
            "Branch `{head}` has conflicts with `{base}`. Resolve conflicts before launching {}.",
            preset.display_name
        ),
        _ => format!(
            "PR Pulse will fetch `{head}`, sync with `{base}` in a separate worktree, then open {} in a terminal. Nothing will be pushed.",
            preset.display_name
        ),
    };

    AgentPreflightResult {
        can_proceed: blocking_reason.is_none(),
        merge_state_status: pr.merge_state_status.clone(),
        base_ref_name: base,
        head_ref_name: head,
        mapping_ok,
        cli_ok: cli.ok,
        is_fork,
        can_push,
        summary,
        warnings,
        blocking_reason,
    }
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn write_prompt_file(
    app_data_dir: &Path,
    pr_number: u64,
    prompt: &str,
) -> Result<PathBuf, String> {
    let dir = app_data_dir.join("prompts");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create prompts directory: {e}"))?;
    let path = dir.join(format!("pr-{pr_number}-{}.md", now_ms()));
    fs::write(&path, prompt).map_err(|e| format!("Failed to write prompt file: {e}"))?;
    Ok(path)
}

#[cfg(target_os = "windows")]
fn ps_single_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

pub fn launch_agent_in_terminal(
    worktree_path: &Path,
    executable: &str,
    args: &[String],
    provider: &AgentProviderKind,
) -> Result<(), String> {
    let preset = preset_for(provider);
    let api_key = secrets::get_agent_api_key(preset.id);

    #[cfg(target_os = "windows")]
    {
        // Launch the same file the CLI check found.
        let resolved =
            executable::find(executable).ok_or_else(|| format!("'{executable}' was not found."))?;
        let mut cmd_parts = vec![format!(
            "& {}",
            ps_single_quote(&resolved.to_string_lossy())
        )];
        for arg in args {
            cmd_parts.push(ps_single_quote(arg));
        }
        let ps_command = cmd_parts.join(" ");

        let mut command = Command::new("cmd");
        command.current_dir(worktree_path).args([
            "/C",
            "start",
            "PR Pulse Agent",
            "powershell.exe",
            "-NoExit",
        ]);
        if executable::is_powershell_script(&resolved) {
            command.args(["-ExecutionPolicy", "Bypass"]);
        }
        command.args(["-Command", &ps_command]);
        executable::apply_search_path(&mut command);
        if let (Some(env_name), Some(key)) = (preset.api_key_env, api_key) {
            command.env(env_name, key);
        }
        command
            .spawn()
            .map_err(|e| format!("Failed to open terminal window: {e}"))?;
        Ok(())
    }

    #[cfg(target_os = "macos")]
    {
        let mut quoted = vec![sh_quote(executable)];
        for arg in args {
            quoted.push(sh_quote(arg));
        }
        let cd_cmd = format!(
            "cd {} && {}",
            sh_quote(&worktree_path.to_string_lossy()),
            quoted.join(" ")
        );
        let script = format!(
            "tell application \"Terminal\" to do script \"{}\"",
            cd_cmd.replace('\\', "\\\\").replace('"', "\\\"")
        );
        let mut command = Command::new("osascript");
        command.args(["-e", &script]);
        if let (Some(env_name), Some(key)) = (preset.api_key_env, api_key) {
            command.env(env_name, key);
        }
        command
            .spawn()
            .map_err(|e| format!("Failed to open macOS Terminal: {e}"))?;
        Ok(())
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let term = std::env::var("TERMINAL").unwrap_or_else(|_| "x-terminal-emulator".into());
        let mut command = Command::new(term);
        command
            .current_dir(worktree_path)
            .arg("-e")
            .arg(executable)
            .args(args);
        if let (Some(env_name), Some(key)) = (preset.api_key_env, api_key) {
            command.env(env_name, key);
        }
        command
            .spawn()
            .map_err(|e| format!("Failed to open terminal emulator: {e}"))?;
        Ok(())
    }
}

#[cfg(target_os = "macos")]
fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

pub fn run_agent_for_pr(
    app_data_dir: &Path,
    pr: &PrItem,
    settings: &AppSettings,
    viewer_login: Option<&str>,
    action: AgentActionKind,
) -> AgentRunResult {
    let pre = preflight_pr(pr, settings, viewer_login);
    if !pre.can_proceed {
        return AgentRunResult {
            pr_id: pr.id.clone(),
            action,
            state: "failed".into(),
            message: pre
                .blocking_reason
                .unwrap_or_else(|| "Preflight check failed.".into()),
            worktree_path: None,
            conflicting_files: Vec::new(),
            launched_at_ms: now_ms(),
        };
    }

    let Some(mapping) = find_repo_mapping(&settings.agent, &pr.repo_full_name) else {
        return AgentRunResult {
            pr_id: pr.id.clone(),
            action,
            state: "failed".into(),
            message: format!("No local mapping for {}.", pr.repo_full_name),
            worktree_path: None,
            conflicting_files: Vec::new(),
            launched_at_ms: now_ms(),
        };
    };

    let merge_res = git::prepare_and_merge_worktree(
        app_data_dir,
        Path::new(&mapping.local_path),
        &pr.repo_full_name,
        pr.number,
        &pre.head_ref_name,
        &pre.base_ref_name,
    );

    let worktree_path = match merge_res {
        Ok(git::WorktreeMergeOutcome::Clean { worktree_path }) => worktree_path,
        Ok(git::WorktreeMergeOutcome::Conflicts {
            worktree_path,
            files,
        }) => {
            return AgentRunResult {
                pr_id: pr.id.clone(),
                action,
                state: "failed".into(),
                message: format!(
                    "Merge with {} has conflicts in: {}",
                    pre.base_ref_name,
                    files.join(", ")
                ),
                worktree_path: Some(worktree_path.to_string_lossy().to_string()),
                conflicting_files: files,
                launched_at_ms: now_ms(),
            };
        }
        Err(err) => {
            return AgentRunResult {
                pr_id: pr.id.clone(),
                action,
                state: "failed".into(),
                message: err,
                worktree_path: None,
                conflicting_files: Vec::new(),
                launched_at_ms: now_ms(),
            };
        }
    };

    let ctx = instructions::PromptContext {
        pr_url: &pr.url,
        pr_number: pr.number,
        repo: &pr.repo_full_name,
        base_branch: &pre.base_ref_name,
    };
    let prompt = instructions::build_prompt(
        app_data_dir,
        &action,
        &ctx,
        mapping.extra_instructions_path.as_deref(),
    );

    let prompt_file = match write_prompt_file(app_data_dir, pr.number, &prompt) {
        Ok(p) => p,
        Err(err) => {
            return AgentRunResult {
                pr_id: pr.id.clone(),
                action,
                state: "failed".into(),
                message: err,
                worktree_path: Some(worktree_path.to_string_lossy().to_string()),
                conflicting_files: Vec::new(),
                launched_at_ms: now_ms(),
            };
        }
    };

    let executable = resolve_executable(&settings.agent);
    let args = match build_provider_args(&settings.agent, &prompt_file) {
        Ok(a) => a,
        Err(err) => {
            return AgentRunResult {
                pr_id: pr.id.clone(),
                action,
                state: "failed".into(),
                message: err,
                worktree_path: Some(worktree_path.to_string_lossy().to_string()),
                conflicting_files: Vec::new(),
                launched_at_ms: now_ms(),
            };
        }
    };

    match launch_agent_in_terminal(&worktree_path, &executable, &args, &settings.agent.provider) {
        Ok(()) => AgentRunResult {
            pr_id: pr.id.clone(),
            action,
            state: "launched".into(),
            message: format!(
                "Launched {} in terminal at {}",
                preset_for(&settings.agent.provider).display_name,
                worktree_path.display()
            ),
            worktree_path: Some(worktree_path.to_string_lossy().to_string()),
            conflicting_files: Vec::new(),
            launched_at_ms: now_ms(),
        },
        Err(err) => AgentRunResult {
            pr_id: pr.id.clone(),
            action,
            state: "failed".into(),
            message: err,
            worktree_path: Some(worktree_path.to_string_lossy().to_string()),
            conflicting_files: Vec::new(),
            launched_at_ms: now_ms(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn custom_provider_replaces_prompt_file_placeholder() {
        let settings = AgentSettings {
            enabled: true,
            provider: AgentProviderKind::Custom,
            executable_path: Some("my-agent".into()),
            custom_args: vec!["--file".into(), "{{prompt_file}}".into()],
            repo_mappings: vec![],
        };
        let args = build_provider_args(&settings, Path::new("/tmp/p.md")).unwrap();
        assert_eq!(args, vec!["--file", "/tmp/p.md"]);
    }

    #[test]
    fn find_repo_mapping_is_case_insensitive() {
        let settings = AgentSettings {
            repo_mappings: vec![AgentRepoMapping {
                repo_full_name: "Acme/Web-App".into(),
                local_path: "/repos/web".into(),
                extra_instructions_path: None,
            }],
            ..AgentSettings::default()
        };
        assert!(find_repo_mapping(&settings, "acme/web-app").is_some());
        assert!(find_repo_mapping(&settings, "other/repo").is_none());
    }
}
