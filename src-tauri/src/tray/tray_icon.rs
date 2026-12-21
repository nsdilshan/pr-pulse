use image::{ImageBuffer, Rgba};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, PhysicalPosition, Runtime};
#[cfg(target_os = "macos")]
use tauri_plugin_positioner::{Position, WindowExt};

use crate::state::AppState;

pub const TRAY_ID: &str = "pr-pulse-tray";

/// Renders a crisp 32x32 pull-request icon with an optional notification dot.
pub fn render_tray_icon(needs_attention: usize, has_error: bool) -> Image<'static> {
    let size: u32 = 32;
    let mut img: ImageBuffer<Rgba<u8>, Vec<u8>> = ImageBuffer::from_pixel(size, size, Rgba([0, 0, 0, 0]));

    let fg = Rgba([235, 240, 248, 255]);

    // Left vertical PR stem
    for y in 7..25 {
        for x in 8..11 {
            img.put_pixel(x, y, fg);
        }
    }
    // Top-left circle
    draw_circle(&mut img, 9, 8, 3, fg);
    // Bottom-left circle
    draw_circle(&mut img, 9, 23, 3, fg);

    // Right branch stem + arrow curve
    for y in 12..25 {
        for x in 20..23 {
            img.put_pixel(x, y, fg);
        }
    }
    for x in 14..22 {
        for y in 9..12 {
            img.put_pixel(x, y, fg);
        }
    }
    // Bottom-right circle
    draw_circle(&mut img, 21, 23, 3, fg);

    // Status badge dot in top-right corner
    if has_error {
        draw_circle(&mut img, 25, 7, 5, Rgba([245, 158, 11, 255]));
    } else if needs_attention > 0 {
        draw_circle(&mut img, 25, 7, 5, Rgba([239, 68, 68, 255]));
    }

    let raw = img.into_raw();
    Image::new_owned(raw, size, size)
}

fn draw_circle(img: &mut ImageBuffer<Rgba<u8>, Vec<u8>>, cx: i32, cy: i32, r: i32, color: Rgba<u8>) {
    let (w, h) = (img.width() as i32, img.height() as i32);
    for dy in -r..=r {
        for dx in -r..=r {
            if dx * dx + dy * dy <= r * r {
                let x = cx + dx;
                let y = cy + dy;
                if x >= 0 && y >= 0 && x < w && y < h {
                    img.put_pixel(x as u32, y as u32, color);
                }
            }
        }
    }
}

pub fn toggle_popover<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        if is_visible {
            crate::window_util::hide_popover_window(&window);
        } else {
            #[cfg(target_os = "macos")]
            {
                let _ = window.move_window(Position::TrayCenter);
            }

            #[cfg(not(target_os = "macos"))]
            {
                if let Ok(Some(monitor)) = window
                    .current_monitor()
                    .or_else(|_| window.primary_monitor())
                {
                    let work_area = monitor.work_area();
                    let scale = monitor.scale_factor();
                    let margin = (12.0 * scale).round() as i32;
                    let win_size = window
                        .outer_size()
                        .unwrap_or(tauri::PhysicalSize::new(
                            (400.0 * scale).round() as u32,
                            (580.0 * scale).round() as u32,
                        ));

                    let x = (work_area.position.x + work_area.size.width as i32
                        - win_size.width as i32
                        - margin)
                        .max(work_area.position.x + margin);
                    let y = (work_area.position.y + work_area.size.height as i32
                        - win_size.height as i32
                        - margin)
                        .max(work_area.position.y + margin);

                    let _ = window.set_position(PhysicalPosition::new(x, y));
                }
            }

            crate::window_util::show_popover_window(&window);
        }
    }
}

pub fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open", "Open PR Pulse", true, None::<&str>)?;
    let refresh_item = MenuItem::with_id(app, "refresh", "Refresh now", true, None::<&str>)?;
    let pause_item = MenuItem::with_id(app, "pause", "Pause / Resume polling", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit PR Pulse", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&open_item, &refresh_item, &pause_item, &quit_item])?;
    let icon = render_tray_icon(0, false);

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("PR Pulse — GitHub PR Status")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => toggle_popover(app),
            "refresh" => {
                let state = app.state::<AppState>();
                state.refresh_notify.notify_one();
            }
            "pause" => {
                let state = app.state::<AppState>();
                let next = !state.is_paused();
                state.set_paused(next);
                state.refresh_notify.notify_one();
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            tauri_plugin_positioner::on_tray_event(tray.app_handle(), &event);
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_popover(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

pub fn update_tray_appearance<R: Runtime>(
    app: &AppHandle<R>,
    needs_attention: usize,
    total_open: usize,
    has_error: bool,
    is_paused: bool,
) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_icon(Some(render_tray_icon(needs_attention, has_error)));
        let tooltip = if is_paused {
            "PR Pulse — Polling paused".to_string()
        } else if has_error {
            "PR Pulse — Attention needed (sync error)".to_string()
        } else if needs_attention > 0 {
            format!("PR Pulse — {needs_attention} needing attention ({total_open} open)")
        } else {
            format!("PR Pulse — All clear ({total_open} open)")
        };
        let _ = tray.set_tooltip(Some(&tooltip));
    }
}
