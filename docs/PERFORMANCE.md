# Performance & Resource Budget

PR Pulse is designed to run continuously in the system tray with minimal memory, CPU, and network overhead.

## Targets

- **Idle private memory**: < 60 MB combined when the flyout is hidden
- **Idle CPU**: < 1% averaged over 1 hour
- **Initial JS bundle**: < 150 KB gzipped (Settings view is lazy-loaded)
- **GitHub API requests**: 1 batched GraphQL query per refresh cycle

## How to Measure (Windows)

```powershell
Get-Process pr-pulse | Select-Object Name, @{N='PrivateMB';E={[math]::Round($_.PrivateMemorySize64/1MB,1)}}, CPU
```

Run the app for 1 hour with the flyout closed and record the values in release notes.
