# Security Policy

## Token Storage

PR Pulse stores GitHub Personal Access Tokens exclusively in the operating system's native credential store via the Rust `keyring` crate:

- **Windows**: Windows Credential Manager
- **macOS**: Keychain
- **Linux**: Secret Service (`gnome-keyring` / KWallet)

Tokens are never written to `settings.json`, `localStorage`, or logs.

Settings **Export** downloads a shareable JSON config for teammates (tracked users, scopes, preferences). Exports never include the Personal Access Token. **Import** updates non-secret settings only and leaves the keychain token untouched.

## Reporting a Vulnerability

Please report security vulnerabilities privately via GitHub Security Advisories rather than opening a public issue.
