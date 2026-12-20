# Security Policy

## Token Storage

PR Pulse stores GitHub Personal Access Tokens exclusively in the operating system's native credential store via the Rust `keyring` crate:

- **Windows**: Windows Credential Manager
- **macOS**: Keychain
- **Linux**: Secret Service (`gnome-keyring` / KWallet)

Tokens are never written to `settings.json`, `localStorage`, or logs.

## Reporting a Vulnerability

Please report security vulnerabilities privately via GitHub Security Advisories rather than opening a public issue.
