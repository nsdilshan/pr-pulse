use keyring::Entry;

const SERVICE_NAME: &str = "dev.prpulse.widget";
const TOKEN_USERNAME: &str = "github_pat";
const CHANNEL_WEBHOOK_USERNAME: &str = "channel_webhook_url";

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, TOKEN_USERNAME)
        .map_err(|e| format!("Failed to initialize OS keychain entry: {e}"))
}

fn channel_webhook_entry() -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, CHANNEL_WEBHOOK_USERNAME)
        .map_err(|e| format!("Failed to initialize channel webhook keychain entry: {e}"))
}

pub fn save_token(token: &str) -> Result<(), String> {
    let trimmed = token.trim();
    if trimmed.is_empty() {
        return delete_token();
    }
    let e = entry()?;
    e.set_password(trimmed)
        .map_err(|err| format!("Failed to save PAT to OS keychain: {err}"))
}

pub fn get_token() -> Option<String> {
    let e = entry().ok()?;
    match e.get_password() {
        Ok(val) if !val.trim().is_empty() => Some(val),
        _ => None,
    }
}

pub fn has_token() -> bool {
    get_token().is_some()
}

pub fn delete_token() -> Result<(), String> {
    let e = entry()?;
    match e.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(err) => Err(format!("Failed to delete PAT from OS keychain: {err}")),
    }
}

pub fn save_channel_webhook(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return delete_channel_webhook();
    }
    let e = channel_webhook_entry()?;
    e.set_password(trimmed)
        .map_err(|err| format!("Failed to save channel webhook to OS keychain: {err}"))
}

pub fn get_channel_webhook() -> Option<String> {
    let e = channel_webhook_entry().ok()?;
    match e.get_password() {
        Ok(val) if !val.trim().is_empty() => Some(val),
        _ => None,
    }
}

pub fn has_channel_webhook() -> bool {
    get_channel_webhook().is_some()
}

pub fn delete_channel_webhook() -> Result<(), String> {
    let e = channel_webhook_entry()?;
    match e.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(err) => Err(format!(
            "Failed to delete channel webhook from OS keychain: {err}"
        )),
    }
}

fn agent_api_key_entry(provider_key: &str) -> Result<Entry, String> {
    let username = format!("agent_api_key_{provider_key}");
    Entry::new(SERVICE_NAME, &username)
        .map_err(|e| format!("Failed to initialize agent API key keychain entry: {e}"))
}

pub fn save_agent_api_key(provider_key: &str, api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return delete_agent_api_key(provider_key);
    }
    let e = agent_api_key_entry(provider_key)?;
    e.set_password(trimmed)
        .map_err(|err| format!("Failed to save agent API key to OS keychain: {err}"))
}

pub fn get_agent_api_key(provider_key: &str) -> Option<String> {
    let e = agent_api_key_entry(provider_key).ok()?;
    match e.get_password() {
        Ok(val) if !val.trim().is_empty() => Some(val),
        _ => None,
    }
}

pub fn has_agent_api_key(provider_key: &str) -> bool {
    get_agent_api_key(provider_key).is_some()
}

pub fn delete_agent_api_key(provider_key: &str) -> Result<(), String> {
    let e = agent_api_key_entry(provider_key)?;
    match e.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(err) => Err(format!(
            "Failed to delete agent API key from OS keychain: {err}"
        )),
    }
}
