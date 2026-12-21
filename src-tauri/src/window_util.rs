use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{Runtime, WebviewWindow};

/// Ignore focus-loss for a short window after show (tray click / compositor flicker).
const FOCUS_LOSS_SUPPRESS_AFTER_SHOW_MS: u64 = 300;
/// Wait before acting on blur so WebView2 / dialogs can settle.
const FOCUS_LOSS_DEBOUNCE_MS: u64 = 150;

static LAST_SHOW_MS: AtomicU64 = AtomicU64::new(0);
static FOCUS_SEQ: AtomicU64 = AtomicU64::new(0);
static AUTO_HIDE_SUPPRESSED: AtomicBool = AtomicBool::new(false);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn mark_popover_shown() {
    LAST_SHOW_MS.store(now_ms(), Ordering::Relaxed);
    FOCUS_SEQ.fetch_add(1, Ordering::AcqRel);
}

pub fn set_auto_hide_suppressed(suppressed: bool) {
    AUTO_HIDE_SUPPRESSED.store(suppressed, Ordering::Relaxed);
    if suppressed {
        FOCUS_SEQ.fetch_add(1, Ordering::AcqRel);
    }
}

pub fn is_auto_hide_suppressed() -> bool {
    AUTO_HIDE_SUPPRESSED.load(Ordering::Relaxed)
}

pub fn hide_popover_window<R: Runtime>(window: &WebviewWindow<R>) {
    let _ = window.hide();

    #[cfg(target_os = "windows")]
    {
        // decorations:false + alwaysOnTop + skipTaskbar can make Tauri hide() a no-op.
        if let Ok(hwnd) = window.hwnd() {
            unsafe {
                windows_sys::Win32::UI::WindowsAndMessaging::ShowWindow(
                    hwnd.0 as windows_sys::Win32::Foundation::HWND,
                    windows_sys::Win32::UI::WindowsAndMessaging::SW_HIDE,
                );
            }
        }
    }
}

#[cfg(target_os = "windows")]
fn popover_holds_foreground<R: Runtime>(window: &WebviewWindow<R>) -> bool {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetAncestor, GetForegroundWindow, GA_ROOT};

    let Ok(hwnd) = window.hwnd() else {
        return false;
    };
    let root = hwnd.0 as HWND;
    unsafe {
        let fg = GetForegroundWindow();
        if fg.is_null() {
            return false;
        }
        if fg == root {
            return true;
        }
        // WebView2 keeps keyboard focus on a child HWND.
        GetAncestor(fg, GA_ROOT) == root
    }
}

#[cfg(not(target_os = "windows"))]
fn popover_holds_foreground<R: Runtime>(window: &WebviewWindow<R>) -> bool {
    window.is_focused().unwrap_or(false)
}

/// Handle Focused(false): debounce, then hide when unpinned and truly unfocused.
pub fn on_popover_focus_lost<R: Runtime>(
    window: WebviewWindow<R>,
    is_pinned: impl Fn() -> bool + Send + Sync + 'static,
) {
    let seq = FOCUS_SEQ.fetch_add(1, Ordering::AcqRel) + 1;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(FOCUS_LOSS_DEBOUNCE_MS)).await;

        if FOCUS_SEQ.load(Ordering::Acquire) != seq {
            return;
        }
        if is_auto_hide_suppressed() || is_pinned() {
            return;
        }

        let last_show = LAST_SHOW_MS.load(Ordering::Relaxed);
        if last_show != 0 && now_ms().saturating_sub(last_show) < FOCUS_LOSS_SUPPRESS_AFTER_SHOW_MS
        {
            return;
        }

        if !window.is_visible().unwrap_or(false) {
            return;
        }
        if popover_holds_foreground(&window) {
            return;
        }

        hide_popover_window(&window);
    });
}

pub fn show_popover_window<R: Runtime>(window: &WebviewWindow<R>) {
    let _ = window.show();
    let _ = window.set_focus();
    mark_popover_shown();
}
