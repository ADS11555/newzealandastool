//! Remembers where the windows were, and refuses to reopen them off-screen.
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Mutex};
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewWindow};

const FILE: &str = "windows.json";

/// Position in physical pixels, size in logical pixels, so a change of scaling keeps the same look.
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct Place {
    x: i32,
    y: i32,
    width: f64,
    height: f64,
    #[serde(default)]
    maximized: bool,
}

#[derive(Default)]
pub struct Places(Mutex<HashMap<String, Place>>);

#[derive(Clone, Copy)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// True when enough of the title bar is on one screen to see it and drag it.
pub fn is_reachable(x: i32, y: i32, width: i32, screens: &[Area]) -> bool {
    screens.iter().any(|s| {
        let across = (x + width).min(s.x + s.width) - x.max(s.x);
        across >= 120.min(width) && y >= s.y - 10 && y + 40 <= s.y + s.height
    })
}

pub fn load(app: &AppHandle) {
    let saved = crate::storage::read(app, FILE)
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    *app.state::<Places>().0.lock().unwrap() = saved;
}

pub fn save(app: &AppHandle) {
    let places = app.state::<Places>().0.lock().unwrap().clone();
    if let Ok(text) = serde_json::to_string_pretty(&places) {
        let _ = crate::storage::write(app, FILE, &text);
    }
}

pub fn record(window: &tauri::Window) {
    let hidden = !window.is_visible().unwrap_or(false);
    if hidden || window.is_minimized().unwrap_or(false) || window.is_fullscreen().unwrap_or(false) {
        return;
    }
    let state = window.state::<Places>();
    let mut places = state.0.lock().unwrap();
    if window.is_maximized().unwrap_or(false) {
        if let Some(place) = places.get_mut(window.label()) {
            place.maximized = true;
        }
        return;
    }
    if let (Ok(position), Ok(size), Ok(scale)) =
        (window.outer_position(), window.inner_size(), window.scale_factor())
    {
        let size = size.to_logical::<f64>(scale);
        places.insert(
            window.label().into(),
            Place { x: position.x, y: position.y, width: size.width, height: size.height, maximized: false },
        );
    }
}

/// Puts the window back. Leaves it in the centre when there is no usable saved position.
pub fn restore(window: &WebviewWindow, min: (f64, f64)) {
    let saved = window.state::<Places>().0.lock().unwrap().get(window.label()).copied();
    let Some(place) = saved else { return };
    let size = LogicalSize::new(place.width.clamp(min.0, 10_000.0), place.height.clamp(min.1, 10_000.0));
    let screens: Vec<Area> = window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| Area {
            x: m.position().x,
            y: m.position().y,
            width: m.size().width as i32,
            height: m.size().height as i32,
        })
        .collect();
    let width = (size.width * window.scale_factor().unwrap_or(1.0)) as i32;
    if is_reachable(place.x, place.y, width, &screens) {
        // Move first: the size in pixels depends on the scaling of the screen it lands on.
        let _ = window.set_position(PhysicalPosition::new(place.x, place.y));
        let _ = window.set_size(size);
    } else {
        let _ = window.set_size(size);
        let _ = window.center();
    }
    if place.maximized {
        let _ = window.maximize();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ONE: [Area; 1] = [Area { x: 0, y: 0, width: 1920, height: 1080 }];

    #[test]
    fn on_screen_positions_are_kept() {
        assert!(is_reachable(100, 100, 1120, &ONE));
        assert!(is_reachable(-900, 0, 1120, &ONE));
        assert!(is_reachable(1700, 900, 1120, &ONE));
    }

    #[test]
    fn off_screen_positions_are_refused() {
        assert!(!is_reachable(1920, 100, 1120, &ONE));
        assert!(!is_reachable(-1100, 100, 1120, &ONE));
        assert!(!is_reachable(100, 1070, 1120, &ONE));
        assert!(!is_reachable(100, -500, 1120, &ONE));
        assert!(!is_reachable(100, 100, 1120, &[]));
    }

    #[test]
    fn second_screen_counts() {
        let two = [ONE[0], Area { x: -1280, y: 0, width: 1280, height: 1024 }];
        assert!(is_reachable(-1200, 50, 1120, &two));
    }
}
