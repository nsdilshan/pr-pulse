# Contributing to PR Pulse

Thank you for your interest in contributing!

## Development Workflow

1. Fork the repository and create a feature branch.
2. Run `npm install`.
3. Verify frontend checks:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
4. Verify Rust backend checks:
   ```bash
   cd src-tauri
   cargo fmt --check
   cargo clippy -- -D warnings
   cargo test
   ```
5. Open a pull request describing what changed and why.
