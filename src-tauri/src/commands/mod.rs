use tauri::{AppHandle, Emitter, Manager, Runtime, State};
use tauri_plugin_autostart::ManagerExt;

use crate::agents;
use crate::channels;
use crate::config::secrets;
use crate::config::settings::save_settings as persist_settings;
use crate::models::{
    AgentActionKind, AgentCliCheckResult, AgentInstructionFile, AgentPreflightResult,
    AgentProviderKind, AgentRunResult, AgentSettings, AppSettings, ChannelPrRef,
    ChannelProviderKind, ChannelSendResult, ConnectionStatus, PrSnapshot, TrackedUser,
};
use crate::state::AppState;
use crate::tray::poller::run_once;

#[tauri::command]
pub async fn get_snapshot(state: State<'_, AppState>) -> Result<PrSnapshot, String> {
    let mut snap = state.snapshot.read().await.clone();
    snap.has_token = secrets::has_token();
    snap.is_paused = state.is_paused();
    Ok(snap)
}

#[tauri::command]
pub async fn refresh_now<R: Runtime>(app: AppHandle<R>) -> Result<PrSnapshot, String> {
    Ok(run_once(&app).await)
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
pub async fn save_settings<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    persist_settings(&state.app_data_dir, &settings)?;

    let autostart = app.autolaunch();
    if settings.launch_at_login {
        let _ = autostart.enable();
    } else {
        let _ = autostart.disable();
    }

    {
        let mut guard = state.settings.write().await;
        *guard = settings.clone();
    }

    state.refresh_notify.notify_one();
    Ok(settings)
}

#[tauri::command]
pub async fn save_token(state: State<'_, AppState>, token: String) -> Result<bool, String> {
    secrets::save_token(&token)?;
    let has = secrets::has_token();
    {
        let mut snap = state.snapshot.write().await;
        snap.has_token = has;
    }
    state.refresh_notify.notify_one();
    Ok(has)
}

#[tauri::command]
pub async fn has_token() -> Result<bool, String> {
    Ok(secrets::has_token())
}

#[tauri::command]
pub async fn test_connection(
    state: State<'_, AppState>,
    graphql_url: String,
    token: Option<String>,
) -> Result<ConnectionStatus, String> {
    let resolved = token
        .filter(|t| !t.trim().is_empty())
        .or_else(secrets::get_token)
        .ok_or_else(|| "No Personal Access Token provided.".to_string())?;

    Ok(state.github.test_connection(&graphql_url, &resolved).await)
}

#[tauri::command]
pub async fn lookup_github_user(
    state: State<'_, AppState>,
    login: String,
) -> Result<TrackedUser, String> {
    let token = secrets::get_token()
        .ok_or_else(|| "Save a Personal Access Token first to look up users.".to_string())?;
    let url = state.settings.read().await.graphql_url.clone();
    state.github.lookup_user(&url, &token, &login).await
}

#[tauri::command]
pub async fn set_pinned(state: State<'_, AppState>, pinned: bool) -> Result<bool, String> {
    state.set_pinned(pinned);
    Ok(pinned)
}

#[tauri::command]
pub async fn get_pinned(state: State<'_, AppState>) -> Result<bool, String> {
    Ok(state.is_pinned())
}

#[tauri::command]
pub async fn set_paused(state: State<'_, AppState>, paused: bool) -> Result<bool, String> {
    state.set_paused(paused);
    state.refresh_notify.notify_one();
    Ok(paused)
}

#[tauri::command]
pub async fn hide_popover<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        crate::window_util::hide_popover_window(&window);
    }
    Ok(())
}

#[tauri::command]
pub async fn set_auto_hide_suppressed(suppressed: bool) -> Result<(), String> {
    crate::window_util::set_auto_hide_suppressed(suppressed);
    Ok(())
}

#[tauri::command]
pub async fn enable_auto_merge<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    pr_id: String,
) -> Result<PrSnapshot, String> {
    let token = secrets::get_token()
        .ok_or_else(|| "Save a Personal Access Token first to enable auto-merge.".to_string())?;
    let graphql_url = state.settings.read().await.graphql_url.clone();

    state
        .github
        .enable_auto_merge(&graphql_url, &token, &pr_id)
        .await?;

    let mut snap = state.snapshot.write().await;
    if let Some(pr) = snap.prs.iter_mut().find(|p| p.id == pr_id) {
        pr.auto_merge_enabled = true;
        pr.viewer_can_enable_auto_merge = false;
    }
    snap.has_token = true;
    snap.is_paused = state.is_paused();
    let cloned = snap.clone();
    drop(snap);

    let _ = app.emit("pr-data-updated", &cloned);
    Ok(cloned)
}

#[tauri::command]
pub async fn write_config_export(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| format!("Failed to write config: {e}"))
}

#[tauri::command]
pub async fn read_config_import(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("Failed to read config: {e}"))
}

#[tauri::command]
pub async fn save_channel_webhook(url: String) -> Result<bool, String> {
    secrets::save_channel_webhook(&url)?;
    Ok(secrets::has_channel_webhook())
}

#[tauri::command]
pub async fn has_channel_webhook() -> Result<bool, String> {
    Ok(secrets::has_channel_webhook())
}

#[tauri::command]
pub async fn test_channel_connection(
    state: State<'_, AppState>,
    provider: ChannelProviderKind,
    webhook_url: Option<String>,
) -> Result<ChannelSendResult, String> {
    let resolved = webhook_url
        .filter(|u| !u.trim().is_empty())
        .or_else(secrets::get_channel_webhook)
        .ok_or_else(|| "No webhook URL provided. Save one in Integrations first.".to_string())?;

    let channel_name = state.settings.read().await.channel.channel_name.clone();
    let label = if channel_name.trim().is_empty() {
        "your channel".to_string()
    } else {
        channel_name
    };
    let message = format!("PR Pulse test message — channel connection looks good ({label}).");

    Ok(channels::post_webhook(&provider, &resolved, &message, &[]).await)
}

#[tauri::command]
pub async fn send_channel_message(
    state: State<'_, AppState>,
    message: String,
    prs: Vec<ChannelPrRef>,
) -> Result<ChannelSendResult, String> {
    let settings = state.settings.read().await.clone();
    if !settings.channel.enabled {
        return Ok(ChannelSendResult {
            ok: false,
            error: Some(
                "Communication channel is disabled in Settings → Integrations.".to_string(),
            ),
        });
    }

    let webhook = secrets::get_channel_webhook().ok_or_else(|| {
        "No webhook URL saved. Configure one in Settings → Integrations.".to_string()
    })?;

    let trimmed = message.trim();
    if trimmed.is_empty() {
        return Ok(ChannelSendResult {
            ok: false,
            error: Some("Message cannot be empty.".to_string()),
        });
    }

    Ok(channels::post_webhook(&settings.channel.provider, &webhook, trimmed, &prs).await)
}

#[tauri::command]
pub async fn check_agent_cli(agent_settings: AgentSettings) -> Result<AgentCliCheckResult, String> {
    tokio::task::spawn_blocking(move || agents::check_agent_cli(&agent_settings))
        .await
        .map_err(|e| format!("Failed to check agent CLI: {e}"))
}

#[tauri::command]
pub async fn save_agent_api_key(
    provider: AgentProviderKind,
    api_key: String,
) -> Result<bool, String> {
    let key_id = agents::preset_for(&provider).id;
    secrets::save_agent_api_key(key_id, &api_key)?;
    Ok(secrets::has_agent_api_key(key_id))
}

#[tauri::command]
pub async fn has_agent_api_key(provider: AgentProviderKind) -> Result<bool, String> {
    let key_id = agents::preset_for(&provider).id;
    Ok(secrets::has_agent_api_key(key_id))
}

#[tauri::command]
pub async fn get_agent_instructions(
    state: State<'_, AppState>,
    file: AgentInstructionFile,
) -> Result<String, String> {
    Ok(agents::instructions::load_instruction(
        &state.app_data_dir,
        &file,
    ))
}

#[tauri::command]
pub async fn save_agent_instructions(
    state: State<'_, AppState>,
    file: AgentInstructionFile,
    contents: String,
) -> Result<(), String> {
    agents::instructions::save_instruction(&state.app_data_dir, &file, &contents)
}

#[tauri::command]
pub async fn reset_agent_instructions(
    state: State<'_, AppState>,
    file: AgentInstructionFile,
) -> Result<String, String> {
    agents::instructions::reset_instruction(&state.app_data_dir, &file)
}

#[tauri::command]
pub async fn agent_preflight(
    state: State<'_, AppState>,
    pr_id: String,
) -> Result<AgentPreflightResult, String> {
    let settings = state.settings.read().await.clone();
    let snap = state.snapshot.read().await.clone();
    let pr = snap
        .prs
        .iter()
        .find(|p| p.id == pr_id)
        .cloned()
        .ok_or_else(|| {
            "Pull request not found in current snapshot. Refresh and try again.".to_string()
        })?;
    let viewer = snap.viewer_login.clone();

    tokio::task::spawn_blocking(move || agents::preflight_pr(&pr, &settings, viewer.as_deref()))
        .await
        .map_err(|e| format!("Failed to run preflight check: {e}"))
}

#[tauri::command]
pub async fn run_agent<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    pr_id: String,
    action: AgentActionKind,
) -> Result<AgentRunResult, String> {
    const DOUBLE_LAUNCH_COOLDOWN_MS: u64 = 15_000;
    {
        let runs = state.agent_runs.read().await;
        if let Some(prev) = runs.get(&pr_id) {
            if prev.state == "launched"
                && agents::now_ms().saturating_sub(prev.launched_at_ms) < DOUBLE_LAUNCH_COOLDOWN_MS
            {
                return Err(
                    "Agent was just launched for this PR. Wait a few seconds before launching again."
                        .into(),
                );
            }
        }
    }

    // Re-fetch PR snapshot so we act on fresh state rather than a stale cache.
    let fresh = run_once(&app).await;
    let settings = state.settings.read().await.clone();
    let pr = fresh
        .prs
        .iter()
        .find(|p| p.id == pr_id)
        .cloned()
        .ok_or_else(|| "Pull request is no longer open or visible.".to_string())?;
    let viewer = fresh.viewer_login.clone();
    let app_data_dir = state.app_data_dir.clone();

    let result = tokio::task::spawn_blocking(move || {
        agents::run_agent_for_pr(&app_data_dir, &pr, &settings, viewer.as_deref(), action)
    })
    .await
    .map_err(|e| format!("Failed to run agent: {e}"))?;

    {
        let mut runs = state.agent_runs.write().await;
        runs.insert(pr_id, result.clone());
    }
    let _ = app.emit("agent-run-status", &result);
    Ok(result)
}

#[tauri::command]
pub async fn get_agent_run_status(
    state: State<'_, AppState>,
    pr_id: String,
) -> Result<Option<AgentRunResult>, String> {
    let runs = state.agent_runs.read().await;
    Ok(runs.get(&pr_id).cloned())
}
