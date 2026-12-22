pub mod agents;
pub mod channels;
pub mod commands;
pub mod config;
pub mod github;
pub mod models;
pub mod state;
pub mod tray;
pub mod window_util;

use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tracing_subscriber::EnvFilter;

use crate::state::AppState;
use crate::tray::poller::spawn_poller;
use crate::tray::power::enable_efficiency_mode;
use crate::tray::tray_icon::setup_tray;
use crate::window_util::{hide_popover_window, on_popover_focus_lost};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    enable_efficiency_mode();

    tauri::Builder::default()
        .plugin(tauri_plugin_positioner::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--silent"]),
        ))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let app_data_dir = app
                .path()
                .app_config_dir()
                .expect("Failed to resolve app config directory");

            let app_state = AppState::new(app_data_dir);
            app.manage(app_state);

            setup_tray(app.handle())?;

            if let Some(window) = app.get_webview_window("main") {
                let win_handle = window.clone();
                let app_handle = app.handle().clone();
                window.on_window_event(move |event| match event {
                    WindowEvent::Focused(false) => {
                        let app_handle = app_handle.clone();
                        on_popover_focus_lost(win_handle.clone(), move || {
                            app_handle.state::<AppState>().is_pinned()
                        });
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        hide_popover_window(&win_handle);
                    }
                    _ => {}
                });
            }

            spawn_poller(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_snapshot,
            commands::refresh_now,
            commands::get_settings,
            commands::save_settings,
            commands::save_token,
            commands::has_token,
            commands::test_connection,
            commands::lookup_github_user,
            commands::enable_auto_merge,
            commands::set_pinned,
            commands::get_pinned,
            commands::set_paused,
            commands::hide_popover,
            commands::set_auto_hide_suppressed,
            commands::write_config_export,
            commands::read_config_import,
            commands::save_channel_webhook,
            commands::has_channel_webhook,
            commands::test_channel_connection,
            commands::send_channel_message,
            commands::check_agent_cli,
            commands::save_agent_api_key,
            commands::has_agent_api_key,
            commands::get_agent_instructions,
            commands::save_agent_instructions,
            commands::reset_agent_instructions,
            commands::agent_preflight,
            commands::run_agent,
            commands::get_agent_run_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running PR Pulse");
}
