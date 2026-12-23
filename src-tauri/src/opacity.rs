//! Whole-window opacity. Tauri has no call for this, so each system uses its own.
use tauri::WebviewWindow;

pub fn set(window: &WebviewWindow, percent: u8) {
    let alpha = f64::from(percent.clamp(60, 100)) / 100.0;
    let target = window.clone();
    let _ = window.run_on_main_thread(move || apply(&target, alpha));
}

#[cfg(windows)]
fn apply(window: &WebviewWindow, alpha: f64) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetLayeredWindowAttributes, SetWindowLongPtrW, GWL_EXSTYLE, LWA_ALPHA, WS_EX_LAYERED,
    };
    let Ok(hwnd) = window.hwnd() else { return };
    let hwnd = hwnd.0 as _;
    // SAFETY: `hwnd` belongs to a live window of this process and this runs on its own thread.
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED as isize);
        SetLayeredWindowAttributes(hwnd, 0, (alpha * 255.0).round() as u8, LWA_ALPHA);
    }
}

#[cfg(target_os = "macos")]
fn apply(window: &WebviewWindow, alpha: f64) {
    use objc2::{msg_send, runtime::AnyObject};
    let Ok(ns_window) = window.ns_window() else { return };
    let ns_window = ns_window as *mut AnyObject;
    // SAFETY: a live NSWindow, used on the main thread.
    unsafe {
        let _: () = msg_send![ns_window, setAlphaValue: alpha];
    }
}

#[cfg(target_os = "linux")]
fn apply(window: &WebviewWindow, alpha: f64) {
    use gtk::prelude::WidgetExt;
    if let Ok(gtk_window) = window.gtk_window() {
        gtk_window.set_opacity(alpha);
    }
}
