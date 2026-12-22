use std::fs;
use std::path::{Path, PathBuf};

use crate::models::{AgentActionKind, AgentInstructionFile};

const DEFAULT_COMMON: &str = include_str!("../../resources/instructions/common.md");
const DEFAULT_FIX_CI: &str = include_str!("../../resources/instructions/fix-ci.md");
const DEFAULT_ADDRESS_COMMENTS: &str =
    include_str!("../../resources/instructions/address-comments.md");

const COMBINED_TASK_INTRO: &str = "# Two Tasks in This Session

Complete both tasks below, in order: address the review comments first, then fix the failing CI checks. \
After both are done, re-run the relevant checks against the combined changes and give one final summary covering both tasks.";

pub fn default_contents(file: &AgentInstructionFile) -> &'static str {
    match file {
        AgentInstructionFile::Common => DEFAULT_COMMON,
        AgentInstructionFile::FixCi => DEFAULT_FIX_CI,
        AgentInstructionFile::AddressComments => DEFAULT_ADDRESS_COMMENTS,
    }
}

fn file_name(file: &AgentInstructionFile) -> &'static str {
    match file {
        AgentInstructionFile::Common => "common.md",
        AgentInstructionFile::FixCi => "fix-ci.md",
        AgentInstructionFile::AddressComments => "address-comments.md",
    }
}

fn custom_path(app_data_dir: &Path, file: &AgentInstructionFile) -> PathBuf {
    app_data_dir.join("instructions").join(file_name(file))
}

pub fn load_instruction(app_data_dir: &Path, file: &AgentInstructionFile) -> String {
    let path = custom_path(app_data_dir, file);
    match fs::read_to_string(&path) {
        Ok(text) => text,
        Err(_) => default_contents(file).to_string(),
    }
}

pub fn save_instruction(
    app_data_dir: &Path,
    file: &AgentInstructionFile,
    contents: &str,
) -> Result<(), String> {
    let dir = app_data_dir.join("instructions");
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create instructions directory: {e}"))?;
    let path = dir.join(file_name(file));
    fs::write(&path, contents).map_err(|e| format!("Failed to save instruction file: {e}"))
}

pub fn reset_instruction(
    app_data_dir: &Path,
    file: &AgentInstructionFile,
) -> Result<String, String> {
    let path = custom_path(app_data_dir, file);
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|e| format!("Failed to remove custom instruction file: {e}"))?;
    }
    Ok(default_contents(file).to_string())
}

pub struct PromptContext<'a> {
    pub pr_url: &'a str,
    pub pr_number: u64,
    pub repo: &'a str,
    pub base_branch: &'a str,
}

pub fn render_placeholders(template: &str, ctx: &PromptContext<'_>) -> String {
    template
        .replace("{{pr_url}}", ctx.pr_url)
        .replace("{{pr_number}}", &ctx.pr_number.to_string())
        .replace("{{repo}}", ctx.repo)
        .replace("{{base_branch}}", ctx.base_branch)
}

pub fn build_prompt(
    app_data_dir: &Path,
    action: &AgentActionKind,
    ctx: &PromptContext<'_>,
    extra_instructions_path: Option<&str>,
) -> String {
    let common = load_instruction(app_data_dir, &AgentInstructionFile::Common);
    let mut sections = vec![render_placeholders(&common, ctx)];

    // Comments go first so the final CI verification covers every change.
    let task_files = match action {
        AgentActionKind::FixCi => vec![AgentInstructionFile::FixCi],
        AgentActionKind::AddressComments => vec![AgentInstructionFile::AddressComments],
        AgentActionKind::FixCiAndAddressComments => {
            sections.push(COMBINED_TASK_INTRO.to_string());
            vec![
                AgentInstructionFile::AddressComments,
                AgentInstructionFile::FixCi,
            ]
        }
    };
    for file in &task_files {
        let task = load_instruction(app_data_dir, file);
        sections.push(render_placeholders(&task, ctx));
    }

    if let Some(extra_path) = extra_instructions_path.filter(|p| !p.trim().is_empty()) {
        if let Ok(extra_raw) = fs::read_to_string(extra_path.trim()) {
            let trimmed = extra_raw.trim();
            if !trimmed.is_empty() {
                sections.push(format!(
                    "# Repository-Specific Instructions\n\n{}",
                    render_placeholders(trimmed, ctx)
                ));
            }
        }
    }

    sections.join("\n\n---\n\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_supported_placeholders_only() {
        let ctx = PromptContext {
            pr_url: "https://github.com/acme/app/pull/42",
            pr_number: 42,
            repo: "acme/app",
            base_branch: "main",
        };
        let rendered = render_placeholders(
            "PR #{{pr_number}} on {{repo}} ({{base_branch}}): {{pr_url}} {{pr_title}}",
            &ctx,
        );
        assert_eq!(
            rendered,
            "PR #42 on acme/app (main): https://github.com/acme/app/pull/42 {{pr_title}}"
        );
    }

    #[test]
    fn combined_prompt_has_both_tasks_with_comments_first() {
        let dir = std::env::temp_dir().join(format!(
            "pr-pulse-combined-prompt-test-{}",
            std::process::id()
        ));
        let ctx = PromptContext {
            pr_url: "https://github.com/acme/app/pull/42",
            pr_number: 42,
            repo: "acme/app",
            base_branch: "main",
        };
        let comments_heading = "# Task: Address Unresolved Review Comments";
        let ci_heading = "# Task: Fix Failing CI Checks";

        let combined = build_prompt(&dir, &AgentActionKind::FixCiAndAddressComments, &ctx, None);
        let comments_at = combined.find(comments_heading).unwrap();
        let ci_at = combined.find(ci_heading).unwrap();
        assert!(combined.find(COMBINED_TASK_INTRO).unwrap() < comments_at);
        assert!(comments_at < ci_at);

        let ci_only = build_prompt(&dir, &AgentActionKind::FixCi, &ctx, None);
        assert!(ci_only.contains(ci_heading));
        assert!(!ci_only.contains(comments_heading));
        assert!(!ci_only.contains(COMBINED_TASK_INTRO));
    }

    #[test]
    fn load_save_and_reset_instruction_roundtrip() {
        let tmp = std::env::temp_dir().join(format!(
            "pr-pulse-inst-test-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&tmp);

        let initial = load_instruction(&tmp, &AgentInstructionFile::Common);
        assert_eq!(initial, default_contents(&AgentInstructionFile::Common));

        save_instruction(&tmp, &AgentInstructionFile::Common, "Custom rules").unwrap();
        assert_eq!(
            load_instruction(&tmp, &AgentInstructionFile::Common),
            "Custom rules"
        );

        let reset = reset_instruction(&tmp, &AgentInstructionFile::Common).unwrap();
        assert_eq!(reset, default_contents(&AgentInstructionFile::Common));
        assert_eq!(
            load_instruction(&tmp, &AgentInstructionFile::Common),
            default_contents(&AgentInstructionFile::Common)
        );

        let _ = fs::remove_dir_all(&tmp);
    }
}
