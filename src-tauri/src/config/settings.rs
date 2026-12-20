use std::fs;
use std::path::PathBuf;

use crate::models::{AppSettings, PrSnapshot};

const SETTINGS_FILE: &str = "settings.json";
const CACHE_FILE: &str = "snapshot-cache.json";

pub fn config_dir(app_data_dir: &PathBuf) -> Result<PathBuf, String> {
    if !app_data_dir.exists() {
        fs::create_dir_all(app_data_dir)
            .map_err(|e| format!("Failed to create app config directory: {e}"))?;
    }
    Ok(app_data_dir.clone())
}

pub fn load_settings(app_data_dir: &PathBuf) -> AppSettings {
    let path = app_data_dir.join(SETTINGS_FILE);
    match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or_default(),
        Err(_) => AppSettings::default(),
    }
}

pub fn save_settings(app_data_dir: &PathBuf, settings: &AppSettings) -> Result<(), String> {
    let dir = config_dir(app_data_dir)?;
    let path = dir.join(SETTINGS_FILE);
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write settings: {e}"))
}

pub fn load_cached_snapshot(app_data_dir: &PathBuf) -> Option<PrSnapshot> {
    let path = app_data_dir.join(CACHE_FILE);
    let raw = fs::read_to_string(&path).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn save_cached_snapshot(app_data_dir: &PathBuf, snapshot: &PrSnapshot) -> Result<(), String> {
    let dir = config_dir(app_data_dir)?;
    let path = dir.join(CACHE_FILE);
    let json = serde_json::to_string(snapshot)
        .map_err(|e| format!("Failed to serialize snapshot cache: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write snapshot cache: {e}"))
}
