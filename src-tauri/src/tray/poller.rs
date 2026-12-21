use std::collections::HashSet;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_notification::NotificationExt;
use tracing::{info, warn};

use crate::config::secrets;
use crate::config::settings::save_cached_snapshot;
use crate::models::PrSnapshot;
use crate::state::AppState;
use crate::tray::tray_icon::update_tray_appearance;

pub async fn run_once<R: Runtime>(app: &AppHandle<R>) -> PrSnapshot {
    let state = app.state::<AppState>();
    let is_paused = state.is_paused();
    let settings = state.settings.read().await.clone();

    let Some(token) = secrets::get_token() else {
        let mut snap = state.snapshot.write().await;
        snap.has_token = false;
        snap.is_paused = is_paused;
        snap.error = None;
        let cloned = snap.clone();
        drop(snap);
        update_tray_appearance(app, 0, 0, false, is_paused);
        let _ = app.emit("pr-data-updated", &cloned);
        return cloned;
    };

    if is_paused {
        let mut snap = state.snapshot.write().await;
        snap.is_paused = true;
        let cloned = snap.clone();
        drop(snap);
        update_tray_appearance(
            app,
            cloned.summary.needs_attention,
            cloned.summary.total_unique,
            cloned.error.is_some(),
            true,
        );
        let _ = app.emit("pr-data-updated", &cloned);
        return cloned;
    }

    let prev_attention_ids: HashSet<String> = {
        let prev = state.snapshot.read().await;
        prev.prs
            .iter()
            .filter(|p| p.needs_attention)
            .map(|p| format!("{}:{:?}", p.id, p.attention_reason))
            .collect()
    };

    match state.github.fetch_snapshot(&settings, &token).await {
        Ok(mut next) => {
            next.is_paused = false;
            if settings.notifications_enabled && !prev_attention_ids.is_empty() {
                for pr in next.prs.iter().filter(|p| p.needs_attention) {
                    let key = format!("{}:{:?}", pr.id, pr.attention_reason);
                    if !prev_attention_ids.contains(&key) {
                        let reason = pr.attention_reason.as_deref().unwrap_or("Needs attention");
                        let _ = app
                            .notification()
                            .builder()
                            .title(format!("PR Pulse — {reason}"))
                            .body(format!(
                                "{} (#{}) · {}",
                                pr.title, pr.number, pr.repo_full_name
                            ))
                            .show();
                    }
                }
            }

            if let Err(err) = save_cached_snapshot(&state.app_data_dir, &next) {
                warn!("Failed to persist snapshot cache: {err}");
            }

            update_tray_appearance(
                app,
                next.summary.needs_attention,
                next.summary.total_unique,
                next.error.is_some(),
                false,
            );

            let mut guard = state.snapshot.write().await;
            *guard = next.clone();
            drop(guard);

            let _ = app.emit("pr-data-updated", &next);
            info!(
                "Synced {} PRs ({} needing attention)",
                next.summary.total_unique, next.summary.needs_attention
            );
            next
        }
        Err(err) => {
            warn!("GitHub sync error: {err}");
            let mut guard = state.snapshot.write().await;
            guard.has_token = true;
            guard.is_paused = false;
            guard.error = Some(err);
            let cloned = guard.clone();
            drop(guard);

            update_tray_appearance(
                app,
                cloned.summary.needs_attention,
                cloned.summary.total_unique,
                true,
                false,
            );
            let _ = app.emit("pr-data-updated", &cloned);
            cloned
        }
    }
}

pub fn spawn_poller<R: Runtime>(app: AppHandle<R>) {
    tauri::async_runtime::spawn(async move {
        // Initial sync shortly after startup
        tokio::time::sleep(Duration::from_secs(1)).await;
        let _ = run_once(&app).await;

        loop {
            let (interval_secs, notify) = {
                let state = app.state::<AppState>();
                let base = state
                    .settings
                    .read()
                    .await
                    .refresh_interval_secs
                    .clamp(30, 3600);
                let rate_low = state
                    .snapshot
                    .read()
                    .await
                    .rate_limit
                    .as_ref()
                    .map(|r| r.remaining < 50)
                    .unwrap_or(false);
                let secs = if rate_low { base.max(300) } else { base };
                (secs, state.refresh_notify.clone())
            };

            tokio::select! {
                _ = tokio::time::sleep(Duration::from_secs(interval_secs)) => {}
                _ = notify.notified() => {}
            }

            let _ = run_once(&app).await;
        }
    });
}
