//! Locates CLI executables the way a freshly opened console would.
//!
//! On Windows, `Command::new("agent")` only finds `agent.exe`, but many CLIs are
//! installed as `.cmd` or `.ps1` scripts. The app may also have started before a CLI
//! was installed, so the saved PATH in the registry is searched as well.

use std::path::PathBuf;
use std::process::Command;

#[cfg(target_os = "windows")]
use std::path::Path;

/// Extensions in order of preference. `.ps1` is last because it needs PowerShell.
#[cfg(target_os = "windows")]
const EXTENSIONS: [&str; 5] = ["exe", "com", "cmd", "bat", "ps1"];

/// Resolves a command name or path to a file that can be started.
#[cfg(target_os = "windows")]
pub fn find(name: &str) -> Option<PathBuf> {
    find_in_dirs(name, &search_dirs())
}

/// Other platforms resolve commands through PATH when the process starts.
#[cfg(not(target_os = "windows"))]
pub fn find(name: &str) -> Option<PathBuf> {
    (!name.is_empty()).then(|| PathBuf::from(name))
}

/// Builds a command for a resolved executable without flashing a console window.
#[cfg(target_os = "windows")]
pub fn hidden_command(path: &Path) -> Command {
    use std::os::windows::process::CommandExt;
    use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;

    let mut command = if is_powershell_script(path) {
        let mut ps = Command::new("powershell.exe");
        ps.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"])
            .arg(path);
        ps
    } else {
        Command::new(path)
    };
    command.creation_flags(CREATE_NO_WINDOW);
    apply_search_path(&mut command);
    command
}

#[cfg(not(target_os = "windows"))]
pub fn hidden_command(path: &std::path::Path) -> Command {
    Command::new(path)
}

/// Gives a child process the up-to-date PATH, so tools it needs are found too.
#[cfg(target_os = "windows")]
pub fn apply_search_path(command: &mut Command) {
    if let Ok(joined) = std::env::join_paths(search_dirs()) {
        command.env("PATH", joined);
    }
}

#[cfg(target_os = "windows")]
pub fn is_powershell_script(path: &Path) -> bool {
    path.extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("ps1"))
}

#[cfg(target_os = "windows")]
fn find_in_dirs(name: &str, dirs: &[PathBuf]) -> Option<PathBuf> {
    if name.is_empty() {
        return None;
    }
    if name.contains(['\\', '/']) {
        return find_candidate(Path::new(name));
    }
    dirs.iter().find_map(|dir| find_candidate(&dir.join(name)))
}

#[cfg(target_os = "windows")]
fn find_candidate(base: &Path) -> Option<PathBuf> {
    let has_known_extension = base.extension().is_some_and(|ext| {
        EXTENSIONS
            .iter()
            .any(|known| ext.eq_ignore_ascii_case(known))
    });
    if has_known_extension {
        return base.is_file().then(|| base.to_path_buf());
    }

    // Append rather than replace, so names containing dots keep their full name.
    // Files without an extension are skipped: npm installs Unix scripts that way.
    EXTENSIONS.iter().find_map(|ext| {
        let mut candidate = base.as_os_str().to_owned();
        candidate.push(".");
        candidate.push(ext);
        let candidate = PathBuf::from(candidate);
        candidate.is_file().then_some(candidate)
    })
}

/// Process PATH first, then any saved user or machine entries it is missing.
#[cfg(target_os = "windows")]
fn search_dirs() -> Vec<PathBuf> {
    use windows_sys::Win32::System::Registry::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

    let sources = [
        std::env::var_os("PATH"),
        read_registry_path(HKEY_CURRENT_USER, "Environment").map(Into::into),
        read_registry_path(
            HKEY_LOCAL_MACHINE,
            r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
        )
        .map(Into::into),
    ];

    let mut dirs: Vec<PathBuf> = Vec::new();
    for source in sources.into_iter().flatten() {
        for dir in std::env::split_paths(&source) {
            // Relative entries could resolve inside an untrusted repository.
            if dir.is_absolute() && !dirs.contains(&dir) {
                dirs.push(dir);
            }
        }
    }
    dirs
}

#[cfg(target_os = "windows")]
fn read_registry_path(
    root: windows_sys::Win32::System::Registry::HKEY,
    subkey: &str,
) -> Option<String> {
    use windows_sys::Win32::Foundation::ERROR_SUCCESS;
    use windows_sys::Win32::System::Registry::{RegGetValueW, RRF_RT_REG_SZ};

    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let subkey = wide(subkey);
    let value = wide("Path");

    // 32,767 UTF-16 units is the Windows limit for an environment variable.
    let mut buffer = vec![0u16; 32_768];
    let mut size = (buffer.len() * std::mem::size_of::<u16>()) as u32;

    // SAFETY: both strings are null-terminated, and `size` is the buffer size in bytes.
    // RRF_RT_REG_SZ also accepts REG_EXPAND_SZ values and expands their variables.
    let status = unsafe {
        RegGetValueW(
            root,
            subkey.as_ptr(),
            value.as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            buffer.as_mut_ptr().cast(),
            &mut size,
        )
    };
    if status != ERROR_SUCCESS {
        return None;
    }

    let len = buffer.iter().position(|&c| c == 0)?;
    Some(String::from_utf16_lossy(&buffer[..len]))
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::*;
    use std::fs;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(label: &str) -> Self {
            let dir =
                std::env::temp_dir().join(format!("pr-pulse exe {label} {}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn file(&self, name: &str, contents: &str) -> PathBuf {
            let path = self.0.join(name);
            fs::write(&path, contents).unwrap();
            path
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn prefers_cmd_over_ps1_and_ignores_extensionless_files() {
        let dir = TempDir::new("prefer");
        dir.file("agent", "#!/bin/sh\n");
        dir.file("agent.ps1", "");
        let dirs = [dir.0.clone()];
        assert_eq!(find_in_dirs("agent", &dirs), Some(dir.0.join("agent.ps1")));

        let cmd = dir.file("agent.cmd", "");
        assert_eq!(find_in_dirs("agent", &dirs), Some(cmd));
        assert_eq!(find_in_dirs("missing", &dirs), None);
        assert_eq!(find_in_dirs("", &dirs), None);
    }

    #[test]
    fn resolves_full_paths_with_and_without_extension() {
        let dir = TempDir::new("full");
        let cmd = dir.file("my.agent.cmd", "");
        assert_eq!(find_in_dirs(cmd.to_str().unwrap(), &[]), Some(cmd.clone()));
        let bare = dir.0.join("my.agent");
        assert_eq!(find_in_dirs(bare.to_str().unwrap(), &[]), Some(cmd));
    }

    #[test]
    fn runs_cmd_and_ps1_scripts() {
        let dir = TempDir::new("run");
        for path in [
            dir.file("a.cmd", "@echo off\r\necho got %~1\r\n"),
            dir.file("b.ps1", "Write-Output \"got $($args[0])\"\r\n"),
        ] {
            let output = hidden_command(&path).arg("--version").output().unwrap();
            assert!(output.status.success());
            assert_eq!(
                String::from_utf8_lossy(&output.stdout).trim(),
                "got --version"
            );
        }
    }

    #[test]
    fn reads_saved_machine_path() {
        use windows_sys::Win32::System::Registry::HKEY_LOCAL_MACHINE;
        let path = read_registry_path(
            HKEY_LOCAL_MACHINE,
            r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
        )
        .unwrap();
        assert!(path.to_lowercase().contains("system32"));
        assert!(!path.contains("%SystemRoot%"));
    }
}
