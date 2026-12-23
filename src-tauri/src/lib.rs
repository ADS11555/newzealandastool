//! The desktop shell: windows, settings files, clipboard. It does no calculations.
//! ASTools never reads, changes or sends anything to Roblox.
mod opacity;
mod placement;
mod storage;

use std::{fs::File, io::Read, time::Duration};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;

const SETTINGS: &str = "settings.json";
const MAIN_MIN: (f64, f64) = (880.0, 600.0);
const MINI_MIN: (f64, f64) = (340.0, 420.0);

fn text<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

fn show(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

/// Brings forward the window in use: the mini window when it is open, otherwise the main one.
fn show_current(app: &AppHandle) {
    let mini = app.get_webview_window("mini").filter(|w| w.is_visible().unwrap_or(false));
    if let Some(window) = mini.or_else(|| app.get_webview_window("main")) {
        show(&window);
    }
}

/// Wayland gives apps no way to stay on top.
fn can_stay_on_top(app: &AppHandle) -> bool {
    #[cfg(target_os = "linux")]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        let asked = app.run_on_main_thread(move || {
            use gtk::prelude::ObjectExt;
            let wayland = gtk::gdk::Display::default().is_some_and(|d| d.type_().name().contains("Wayland"));
            let _ = tx.send(!wayland);
        });
        asked.is_ok() && rx.recv_timeout(Duration::from_secs(1)).unwrap_or(false)
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        true
    }
}

/// The page calls this once it is drawn, so the window never opens blank.
#[tauri::command]
fn page_ready(window: WebviewWindow) {
    if window.label() == "main" && !window.is_visible().unwrap_or(false) {
        show(&window);
    }
}

#[tauri::command]
fn load_settings(app: AppHandle) -> Option<String> {
    storage::read(&app, SETTINGS)
}

#[tauri::command]
fn save_settings(app: AppHandle, contents: String) -> Result<(), String> {
    storage::write(&app, SETTINGS, &contents).map_err(text)
}

#[tauri::command]
fn set_dark(app: AppHandle, dark: bool) {
    app.set_theme(Some(if dark { tauri::Theme::Dark } else { tauri::Theme::Light }));
}

#[tauri::command]
fn copy_text(app: AppHandle, contents: String) -> Result<(), String> {
    app.clipboard().write_text(contents).map_err(text)
}

fn close_mini(app: &AppHandle) {
    if let Some(mini) = app.get_webview_window("mini") {
        let _ = mini.hide();
    }
    if let Some(main) = app.get_webview_window("main") {
        show(&main);
    }
    placement::save(app);
}

/// Opens or closes the mini window. Returns whether it can stay on top.
/// Async, because creating a window inside a normal command can lock up on Windows.
#[tauri::command]
async fn set_mini(app: AppHandle, open: bool, percent: u8) -> Result<bool, String> {
    if !open {
        close_mini(&app);
        return Ok(true);
    }
    let on_top = can_stay_on_top(&app);
    let mini = match app.get_webview_window("mini") {
        Some(window) => window,
        None => {
            let window = WebviewWindowBuilder::new(&app, "mini", WebviewUrl::App("index.html".into()))
                .title("ASTools mini")
                .inner_size(340.0, 420.0)
                .min_inner_size(MINI_MIN.0, MINI_MIN.1)
                .maximizable(false)
                .always_on_top(on_top)
                .center()
                .visible(false)
                .background_color(tauri::window::Color(35, 31, 32, 255))
                .build()
                .map_err(text)?;
            placement::restore(&window, MINI_MIN);
            window
        }
    };
    show(&mini);
    opacity::set(&mini, percent);
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    Ok(on_top)
}

#[tauri::command]
fn set_opacity(app: AppHandle, percent: u8) {
    if let Some(mini) = app.get_webview_window("mini") {
        opacity::set(&mini, percent);
    }
}

/// Returns false when the person closes the file window without choosing.
#[tauri::command]
async fn export_file(window: WebviewWindow, contents: String) -> Result<bool, String> {
    let chosen = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Export game-tested numbers")
        .set_file_name("astools-game-tested.json")
        .add_filter("ASTools numbers", &["json"])
        .blocking_save_file();
    let Some(path) = chosen else { return Ok(false) };
    std::fs::write(path.into_path().map_err(text)?, contents).map_err(text)?;
    Ok(true)
}

/// Returns the raw text. The page checks it before anything is used.
#[tauri::command]
async fn import_file(window: WebviewWindow) -> Result<Option<String>, String> {
    let chosen = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Import game-tested numbers")
        .add_filter("ASTools numbers", &["json"])
        .blocking_pick_file();
    let Some(path) = chosen else { return Ok(None) };
    let file = File::open(path.into_path().map_err(text)?).map_err(text)?;
    let mut bytes = Vec::new();
    file.take(300_000).read_to_end(&mut bytes).map_err(text)?;
    Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
}

pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_current(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(placement::Places::default())
        .invoke_handler(tauri::generate_handler![
            page_ready, load_settings, save_settings, set_dark, copy_text, set_mini, set_opacity, export_file, import_file
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            placement::load(&handle);
            if let Some(main) = app.get_webview_window("main") {
                placement::restore(&main, MAIN_MIN);
            }
            // Show the window even if the page never reports that it is ready.
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(1800));
                let any_visible = handle.webview_windows().values().any(|w| w.is_visible().unwrap_or(false));
                if !any_visible {
                    show_current(&handle);
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Moved(_) | WindowEvent::Resized(_) => placement::record(window),
            WindowEvent::CloseRequested { api, .. } => {
                let app = window.app_handle();
                if window.label() == "mini" {
                    api.prevent_close();
                    close_mini(app);
                    let _ = app.emit("mini-closed", ());
                } else {
                    placement::save(app);
                    app.exit(0);
                }
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("ASTools could not start")
        .run(|app, event| match event {
            tauri::RunEvent::Exit => placement::save(app),
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => show_current(app),
            _ => {}
        });
}
