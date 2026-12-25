# PR Pulse

A lightweight, cross-platform system tray widget for **Windows**, **macOS**, and **Linux** that keeps your GitHub Pull Requests, team reviews, channel notifications, and AI-assisted PR fixes one click away—right from your taskbar or menu bar.

Built with **Tauri v2**, **Rust**, **React**, **TypeScript**, and **Tailwind CSS**.

---

## Features

### System Tray Native Experience
- **Always one click away** — Lives in your system tray with a live attention badge indicator, no taskbar clutter, and a pin/unpin toggle to keep the flyout open while you work.
- **Resource-conscious** — Uses a single batched GraphQL query per poll cycle, rate-limit backoff, Windows Efficiency Mode, and small self-contained native installers.

### PR Dashboard & Team Tracking
- **Overview** — At-a-glance 4-card health summary (`Priority`, `Ready to merge`, `Pending`, `Team`) paired with prioritized **Needs Attention** and **Ready to Merge** feeds.
- **My PRs** — Filter your open PRs by `All`, `To Review`, `Failing`, `Ready`, or `Drafts`, with CI status badges (`Checks failed`, `Conflict`, `Changes`, `Ready`), reviewer status indicators, comment counts, and one-click **Auto-merge**.
- **Team Tracking** — Track any GitHub usernames (no special org permissions required) with per-teammate filters, avatars, and PR counts.
- **Scope & Enterprise Support** — Works with `github.com` and GitHub Enterprise Server (custom GraphQL URL), `org:` / `owner/repo` scope filters, and a **Hide draft PRs** toggle.

### Communication Channel Integration
- **Batch Review Requests** — Select multiple PRs directly from the widget and send a formatted review request to **Microsoft Teams**, **Slack**, or **Discord** via webhooks.
- **Customizable Templates** — Edit the message template with `{{pr_list}}`, `{{count}}`, and `{{sender}}` placeholders, preview/edit before sending, and verify delivery with **Test Channel**.

### Local AI Agent Actions
- **One-Click PR Fixes (`Fix CI` / Address Comments)** — Launch **Cursor**, **Claude Code**, or **Codex** directly from a PR card to investigate failing CI checks or address review comments.
- **Safe by Design** — Runs preflight checks (`git`, `gh`, and CLI availability), creates an isolated **git worktree** synced with the base branch so your active workspace stays untouched, and opens an interactive terminal session where nothing is pushed without your approval.
- **Customizable Workflows** — Map `owner/repo` to local folders (with optional extra rules/skills files) and customize reusable prompt instructions (`common.md`, `fix-ci.md`, `address-comments.md`).

### Security, Preferences & Team Sharing
- **OS Keychain Storage** — GitHub PATs, webhook URLs, and optional agent API keys are stored securely in your OS credential store (Windows Credential Manager, macOS Keychain, Linux Secret Service).
- **Preferences** — Configurable refresh intervals (`1m` to `1hr`), desktop notifications, launch at login, and `System` / `Dark` / `Light` themes.
- **Share Config** — Export and import settings as JSON to onboard teammates in seconds (secrets are never exported).

---

## Screenshots

### Dashboard

| Overview | My PRs | Team |
|:---:|:---:|:---:|
| <img src="docs/screenshots/dashboard-overview.png" alt="Overview" width="220" /> | <img src="docs/screenshots/dashboard-my-prs.png" alt="My PRs" width="220" /> | <img src="docs/screenshots/team.png" alt="Team" width="220" /> |

### Review Requests & Channel Messaging

| Send Review Request | Message in MS Teams |
|:---:|:---:|
| <img src="docs/screenshots/send-review.png" alt="Send review request" width="220" /> | <img src="docs/screenshots/teams-message.png" alt="Teams message" width="400" /> |

### AI Agent Actions

| Fix CI: Checking | Fix CI: Preflight |
|:---:|:---:|
| <img src="docs/screenshots/fix-ci-checking.png" alt="Fix CI checking" width="220" /> | <img src="docs/screenshots/fix-ci-preflight.png" alt="Fix CI preflight" width="220" /> |

### Settings

| General | Integrations: Channel | Integrations: AI Agent |
|:---:|:---:|:---:|
| <img src="docs/screenshots/settings-general.png" alt="Settings" width="240" /> | <img src="docs/screenshots/settings-channel.png" alt="Channel settings" width="240" /> | <img src="docs/screenshots/settings-agent.png" alt="AI agent settings" width="240" /> |

---

## Required GitHub PAT Scopes

- **Classic PAT**: `repo` (or `public_repo` for public repositories only) + `read:user`.
- **Fine-grained PAT**: Read access to **Pull requests**, **Commit statuses**, **Checks**, and **Metadata**.
- **Enable auto-merge** (optional): Classic `repo` already covers writes; fine-grained tokens need **Read and write** on **Pull requests**. The target repository must also have auto-merge enabled in its settings.

---

## Local Development

### Prerequisites

- Node.js 20+ and npm
- Rust stable toolchain (`rustup`)
- Platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/)
- *(Optional, for AI Agent Actions)* `git`, GitHub CLI (`gh`), and your preferred coding agent CLI (`agent`, `claude`, or `codex`)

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

---

## License

MIT — see [LICENSE](LICENSE).
