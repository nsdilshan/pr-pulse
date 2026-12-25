use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::sync::{Notify, RwLock};

use crate::config::secrets;
use crate::config::settings::{load_cached_snapshot, load_settings};
use crate::github::client::GitHubClient;
use crate::models::{AgentRunResult, AppSettings, PrSnapshot};

pub struct AppState {
    pub app_data_dir: PathBuf,
    pub settings: RwLock<AppSettings>,
    pub snapshot: RwLock<PrSnapshot>,
    pub agent_runs: RwLock<HashMap<String, AgentRunResult>>,
    pub github: GitHubClient,
    pub refresh_notify: Arc<Notify>,
    pub pinned: AtomicBool,
    pub paused: AtomicBool,
}

impl AppState {
    pub fn new(app_data_dir: PathBuf) -> Self {
        let settings = load_settings(&app_data_dir);
        let has_token = secrets::has_token();
        let mut snapshot = load_cached_snapshot(&app_data_dir).unwrap_or_default();
        snapshot.has_token = has_token;

        Self {
            app_data_dir,
            settings: RwLock::new(settings),
            snapshot: RwLock::new(snapshot),
            agent_runs: RwLock::new(HashMap::new()),
            github: GitHubClient::new(),
            refresh_notify: Arc::new(Notify::new()),
            pinned: AtomicBool::new(false),
            paused: AtomicBool::new(false),
        }
    }

    pub fn is_pinned(&self) -> bool {
        self.pinned.load(Ordering::Relaxed)
    }

    pub fn set_pinned(&self, val: bool) {
        self.pinned.store(val, Ordering::Relaxed);
    }

    pub fn is_paused(&self) -> bool {
        self.paused.load(Ordering::Relaxed)
    }

    pub fn set_paused(&self, val: bool) {
        self.paused.store(val, Ordering::Relaxed);
    }
}
