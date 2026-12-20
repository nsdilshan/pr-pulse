use keyring::Entry;

const SERVICE_NAME: &str = "dev.prpulse.widget";
const TOKEN_USERNAME: &str = "github_pat";

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, TOKEN_USERNAME)
        .map_err(|e| format!("Failed to initialize OS keychain entry: {e}"))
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
