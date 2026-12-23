//! Small text files in the normal settings folder of each system.
use std::{fs, io};
use tauri::{AppHandle, Manager};

fn failed(e: tauri::Error) -> io::Error {
    io::Error::other(e.to_string())
}

pub fn read(app: &AppHandle, name: &str) -> Option<String> {
    fs::read_to_string(app.path().app_config_dir().ok()?.join(name)).ok()
}

/// Writes a new file and swaps it in, so a crash never leaves half a file.
pub fn write(app: &AppHandle, name: &str, text: &str) -> io::Result<()> {
    let folder = app.path().app_config_dir().map_err(failed)?;
    fs::create_dir_all(&folder)?;
    let new = folder.join(format!("{name}.new"));
    fs::write(&new, text)?;
    fs::rename(new, folder.join(name))
}
