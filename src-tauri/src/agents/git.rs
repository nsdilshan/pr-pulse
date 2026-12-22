use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, PartialEq, Eq)]
pub enum WorktreeMergeOutcome {
    Clean {
        worktree_path: PathBuf,
    },
    Conflicts {
        worktree_path: PathBuf,
        files: Vec<String>,
    },
}

fn run_git(cwd: &Path, args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .current_dir(cwd)
        .args(args)
        .output()
        .map_err(|e| format!("Failed to run git {}: {e}", args.join(" ")))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if output.status.success() {
        Ok(stdout)
    } else {
        let detail = if !stderr.is_empty() { stderr } else { stdout };
        Err(format!("git {} failed: {detail}", args.join(" ")))
    }
}

/// Extracts `(host, owner/repo)` from common GitHub HTTPS or SSH remote URLs.
pub fn parse_remote_host_and_repo(remote_url: &str) -> Option<(String, String)> {
    let trimmed = remote_url.trim().trim_end_matches('/');
    let stripped = trimmed.strip_suffix(".git").unwrap_or(trimmed);

    if let Some(rest) = stripped
        .strip_prefix("https://")
        .or_else(|| stripped.strip_prefix("http://"))
    {
        let mut parts = rest.splitn(2, '/');
        let host = parts.next()?.split('@').next_back()?.to_lowercase();
        let path = parts.next()?.trim_start_matches('/').to_lowercase();
        return Some((host, path));
    }

    if let Some(rest) = stripped.strip_prefix("ssh://") {
        let mut parts = rest.splitn(2, '/');
        let host = parts.next()?.split('@').next_back()?.to_lowercase();
        let path = parts.next()?.trim_start_matches('/').to_lowercase();
        return Some((host, path));
    }

    // SCP-like syntax: git@github.com:owner/repo
    if let Some((left, path)) = stripped.split_once(':') {
        let host = left.split('@').next_back()?.to_lowercase();
        return Some((host, path.trim_start_matches('/').to_lowercase()));
    }

    None
}

pub fn expected_host_from_graphql_url(graphql_url: &str) -> String {
    let trimmed = graphql_url.trim();
    if trimmed.is_empty() || trimmed.contains("api.github.com") {
        return "github.com".to_string();
    }
    let without_scheme = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(trimmed);
    without_scheme
        .split('/')
        .next()
        .unwrap_or("github.com")
        .to_lowercase()
}

pub fn validate_repo_remote(
    local_path: &Path,
    repo_full_name: &str,
    graphql_url: &str,
) -> Result<(), String> {
    if !local_path.is_dir() {
        return Err(format!(
            "Mapped local path does not exist or is not a directory: {}",
            local_path.display()
        ));
    }

    let remote_url = run_git(local_path, &["remote", "get-url", "origin"])?;
    let Some((host, repo)) = parse_remote_host_and_repo(&remote_url) else {
        return Err(format!(
            "Could not parse origin remote URL '{remote_url}'."
        ));
    };

    let expected_host = expected_host_from_graphql_url(graphql_url);
    if host != expected_host {
        return Err(format!(
            "Origin host '{host}' does not match configured GitHub host '{expected_host}'."
        ));
    }

    if repo != repo_full_name.trim().to_lowercase() {
        return Err(format!(
            "Origin repository '{repo}' does not match PR repository '{repo_full_name}'."
        ));
    }

    Ok(())
}

fn sanitize_slug(input: &str) -> String {
    input
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect()
}

pub fn worktree_dir_for_pr(app_data_dir: &Path, repo_full_name: &str, pr_number: u64) -> PathBuf {
    let slug = sanitize_slug(repo_full_name);
    app_data_dir
        .join("worktrees")
        .join(format!("{slug}-pr-{pr_number}"))
}

pub fn is_worktree_clean(worktree_path: &Path) -> Result<bool, String> {
    let status = run_git(worktree_path, &["status", "--porcelain"])?;
    Ok(status.is_empty())
}

pub fn has_unpushed_commits(worktree_path: &Path, remote_ref: &str) -> Result<bool, String> {
    let count = run_git(
        worktree_path,
        &["rev-list", "--count", &format!("{remote_ref}..HEAD")],
    )?;
    Ok(count.trim() != "0")
}

pub fn prepare_and_merge_worktree(
    app_data_dir: &Path,
    local_path: &Path,
    repo_full_name: &str,
    pr_number: u64,
    head_ref: &str,
    base_ref: &str,
) -> Result<WorktreeMergeOutcome, String> {
    if head_ref.trim().is_empty() || base_ref.trim().is_empty() {
        return Err("PR branch names are missing; refresh PR data and try again.".into());
    }

    // Fetch both PR head and base branch from origin.
    run_git(local_path, &["fetch", "origin", head_ref, base_ref])?;

    let wt_path = worktree_dir_for_pr(app_data_dir, repo_full_name, pr_number);
    if let Some(parent) = wt_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create worktrees directory: {e}"))?;
    }

    let remote_head = format!("origin/{head_ref}");
    let remote_base = format!("origin/{base_ref}");

    if wt_path.exists() {
        if !is_worktree_clean(&wt_path)? {
            return Err(format!(
                "Existing worktree at {} has uncommitted changes. Review or clean it first.",
                wt_path.display()
            ));
        }
        if has_unpushed_commits(&wt_path, &remote_head).unwrap_or(false) {
            return Err(format!(
                "Existing worktree at {} has unpushed commits. Push or remove them first.",
                wt_path.display()
            ));
        }
        run_git(&wt_path, &["checkout", "--detach", &remote_head])?;
    } else {
        let wt_str = wt_path
            .to_str()
            .ok_or_else(|| "Worktree path contains invalid UTF-8.".to_string())?;
        // Use detached HEAD at origin/<head_ref> so we never fail when the branch is
        // already checked out in the user's primary working copy.
        run_git(
            local_path,
            &["worktree", "add", "--detach", wt_str, &remote_head],
        )?;
    }

    // Merge latest base branch into the PR head in the worktree.
    let merge_output = Command::new("git")
        .current_dir(&wt_path)
        .args(["merge", "--no-edit", &remote_base])
        .output()
        .map_err(|e| format!("Failed to run git merge: {e}"))?;

    if merge_output.status.success() {
        return Ok(WorktreeMergeOutcome::Clean {
            worktree_path: wt_path,
        });
    }

    // Check for unmerged (conflicting) files, then abort to leave worktree clean.
    let unmerged = run_git(&wt_path, &["diff", "--name-only", "--diff-filter=U"])
        .unwrap_or_default()
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>();

    let _ = run_git(&wt_path, &["merge", "--abort"]);

    if !unmerged.is_empty() {
        Ok(WorktreeMergeOutcome::Conflicts {
            worktree_path: wt_path,
            files: unmerged,
        })
    } else {
        let stderr = String::from_utf8_lossy(&merge_output.stderr)
            .trim()
            .to_string();
        Err(format!("Failed to merge {remote_base}: {stderr}"))
    }
}

pub fn remove_worktree_if_clean(
    local_path: &Path,
    worktree_path: &Path,
    remote_head: &str,
) -> Result<(), String> {
    if !worktree_path.exists() {
        return Ok(());
    }
    if !is_worktree_clean(worktree_path)? {
        return Err("Refusing to remove worktree with uncommitted changes.".into());
    }
    if has_unpushed_commits(worktree_path, remote_head).unwrap_or(false) {
        return Err("Refusing to remove worktree with unpushed commits.".into());
    }
    let wt_str = worktree_path
        .to_str()
        .ok_or_else(|| "Worktree path contains invalid UTF-8.".to_string())?;
    run_git(local_path, &["worktree", "remove", wt_str])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_https_and_ssh_remotes() {
        assert_eq!(
            parse_remote_host_and_repo("https://github.com/Acme/App.git"),
            Some(("github.com".into(), "acme/app".into()))
        );
        assert_eq!(
            parse_remote_host_and_repo("git@github.enterprise.local:Org/Repo.git"),
            Some(("github.enterprise.local".into(), "org/repo".into()))
        );
    }

    #[test]
    fn worktree_clean_merge_and_conflict_abort() {
        let base = std::env::temp_dir().join(format!("pr-pulse-git-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let origin = base.join("origin.git");
        let local = base.join("local");
        let data = base.join("data");
        fs::create_dir_all(&origin).unwrap();
        fs::create_dir_all(&local).unwrap();
        fs::create_dir_all(&data).unwrap();

        run_git(&origin, &["init", "--bare"]).unwrap();
        run_git(&local, &["init", "-b", "main"]).unwrap();
        run_git(&local, &["config", "user.email", "test@example.com"]).unwrap();
        run_git(&local, &["config", "user.name", "Test"]).unwrap();
        run_git(
            &local,
            &["remote", "add", "origin", origin.to_str().unwrap()],
        )
        .unwrap();

        fs::write(local.join("file.txt"), "line1\n").unwrap();
        run_git(&local, &["add", "."]).unwrap();
        run_git(&local, &["commit", "-m", "init"]).unwrap();
        run_git(&local, &["push", "-u", "origin", "main"]).unwrap();

        // Create clean PR branch touching another file.
        run_git(&local, &["checkout", "-b", "feat/clean"]).unwrap();
        fs::write(local.join("other.txt"), "hello\n").unwrap();
        run_git(&local, &["add", "."]).unwrap();
        run_git(&local, &["commit", "-m", "feat"]).unwrap();
        run_git(&local, &["push", "-u", "origin", "feat/clean"]).unwrap();

        // Advance main without conflict.
        run_git(&local, &["checkout", "main"]).unwrap();
        fs::write(local.join("main_only.txt"), "main\n").unwrap();
        run_git(&local, &["add", "."]).unwrap();
        run_git(&local, &["commit", "-m", "main advance"]).unwrap();
        run_git(&local, &["push", "origin", "main"]).unwrap();

        let outcome =
            prepare_and_merge_worktree(&data, &local, "acme/app", 1, "feat/clean", "main").unwrap();
        match outcome {
            WorktreeMergeOutcome::Clean { worktree_path } => {
                assert!(worktree_path.join("other.txt").exists());
                assert!(worktree_path.join("main_only.txt").exists());
            }
            other => panic!("Expected clean merge, got {other:?}"),
        }

        // Now create a conflicting PR branch.
        run_git(&local, &["checkout", "-b", "feat/conflict", "HEAD~1"]).unwrap();
        fs::write(local.join("file.txt"), "branch change\n").unwrap();
        run_git(&local, &["add", "."]).unwrap();
        run_git(&local, &["commit", "-m", "conflict branch"]).unwrap();
        run_git(&local, &["push", "-u", "origin", "feat/conflict"]).unwrap();

        run_git(&local, &["checkout", "main"]).unwrap();
        fs::write(local.join("file.txt"), "main change\n").unwrap();
        run_git(&local, &["add", "."]).unwrap();
        run_git(&local, &["commit", "-m", "conflict main"]).unwrap();
        run_git(&local, &["push", "origin", "main"]).unwrap();

        let conflict =
            prepare_and_merge_worktree(&data, &local, "acme/app", 2, "feat/conflict", "main")
                .unwrap();
        match conflict {
            WorktreeMergeOutcome::Conflicts {
                worktree_path,
                files,
            } => {
                assert_eq!(files, vec!["file.txt".to_string()]);
                assert!(is_worktree_clean(&worktree_path).unwrap());
            }
            other => panic!("Expected conflicts, got {other:?}"),
        }

        let _ = fs::remove_dir_all(&base);
    }
}
