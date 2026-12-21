# PR Pulse

A lightweight, cross-platform system tray widget for **Windows**, **macOS**, and **Linux** that surfaces GitHub Pull Request health, personal PRs needing attention, and customizable teammate PR tracking—right from your taskbar or menu bar.

Built with **Tauri v2**, **Rust**, **React**, **TypeScript**, and **Tailwind CSS**.

## Highlights

- **Lives in your system tray** — No taskbar window, no Alt+Tab clutter, instant flyout on click.
- **Overview & Needs Attention** — 4-card health summary (`Needs Attention`, `Ready to Merge`, `Waiting Review`, `Team Open`) + prioritized feed for failing checks, changes requested, merge conflicts, and review requests.
- **My PRs** — Filter your own PRs by `All`, `To Review`, `Failing`, `Ready`, or `Drafts`.
- **Flexible Team Tracking** — Pick any GitHub usernames in Settings (no special org role required) to monitor teammates' open PRs, CI status, and stale PRs.
- **Enterprise & Scope Filters** — Supports `github.com` and GitHub Enterprise Server (custom GraphQL URL), plus `org:` and `owner/repo` allowlists.
- **Secure by Default** — Your Personal Access Token is stored in your OS credential store (Windows Credential Manager, macOS Keychain, Linux Secret Service).
- **Share Config** — Export/import Settings as JSON to sync tracked users, scopes, and preferences with teammates (PAT is never included).
- **Resource-Conscious** — Single batched GraphQL query per cycle, rate-limit backoff, Windows Efficiency Mode, and tiny self-contained installers.

## Screenshots

| Overview | My PRs |
|:---:|:---:|
| <img src="docs/screenshots/overview.png" alt="Overview" width="300" /> | <img src="docs/screenshots/my-prs.png" alt="My PRs" width="300" /> |

| Settings | Share Config |
|:---:|:---:|
| <img src="docs/screenshots/settings.png" alt="Settings" width="300" /> | <img src="docs/screenshots/settings-share.png" alt="Share Config" width="300" /> |

## Required GitHub PAT Scopes

- **Classic PAT**: `repo` (or `public_repo` for public repositories only) + `read:user`.
- **Fine-grained PAT**: Read access to **Pull requests**, **Commit statuses**, **Checks**, and **Metadata**.
- **Enable auto-merge** (optional): classic `repo` already covers writes; fine-grained tokens need **Read and write** on **Pull requests**. The target repo must also have auto-merge enabled in its settings.

## Local Development

### Prerequisites

- Node.js 20+ and npm
- Rust stable toolchain (`rustup`)
- Platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/)

### Run in Development

```bash
npm install
npm run tauri dev
```

### Build Self-Contained Installers

```bash
npm run tauri build
```

Installers are generated in `src-tauri/target/release/bundle/`:
- **Windows**: `.exe` (NSIS) and `.msi` (with WebView2 bootstrapper)
- **macOS**: `.dmg` (build on macOS; for a universal binary use `npm run tauri build -- --target universal-apple-darwin`)
- **Linux**: `.AppImage`, `.deb`, and `.rpm`

## License

MIT — see [LICENSE](LICENSE).
