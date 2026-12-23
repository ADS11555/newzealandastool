# ASTools

Take-off and landing calculator for pilots of New Zealand AS, a virtual airline in Airport Simulator on Roblox.
It works offline and is separate from Roblox: it never reads, changes or controls the game.

\* Not Affiliated with Air New Zealand | Virtual Airline in Airport Simulator on Roblox

## Install

| System | File |
| --- | --- |
| Windows 10 and 11, 64-bit | `ASTools_x.y.z_x64-setup.exe` |
| macOS 12 or newer, Apple Silicon and Intel | `ASTools_x.y.z_universal.dmg` |
| Linux, 64-bit | `.AppImage` or `.deb`, when listed in the release |

The installers are not signed with a paid certificate, so Windows and macOS show a warning the first time.
Only continue if the file came from the New Zealand AS release page.

**Windows.** A blue box says "Windows protected your PC". Click **More info**, then **Run anyway**. The publisher is
shown as unknown. On Windows 10, if Microsoft WebView2 is missing, the installer downloads it once from Microsoft.

**macOS.** A message says that Apple could not check ASTools for malware. Click **Done**, open **System Settings >
Privacy & Security**, scroll down and click **Open Anyway**. On macOS 12 to 14 you can also Control-click the app and
choose **Open**. This is needed once for each new version.

**Linux.** Make the AppImage executable (`chmod +x ASTools*.AppImage`) and run it. Some systems need `libfuse2`.
On Wayland, apps may not stay on top, so the mini window can be a normal small window. ASTools says so when that happens.

## Run and build

You need [Node.js](https://nodejs.org) 22.12 or newer, [Rust](https://rustup.rs), and the
[Tauri requirements](https://tauri.app/start/prerequisites/) for your system.

```
npm install
npm run tauri dev      run the app
npm test               test the calculations
npm run tauri build    make the installer for this system
```

Installers are written to `src-tauri/target/release/bundle`. On Windows, keep the project in a short path such as
`C:\dev\astools`: the build tools fail in very long paths.

## Release

1. Set the new version in `package.json` and `src-tauri/Cargo.toml`, run `npm install`, and commit.
2. Tag it with the same number and push the tag:

```
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions tests and builds all three systems. The release is made only if Windows and macOS succeed. A Linux
failure does not stop the release: it is then published without the Linux files. The text of the release is in `.github/release-notes.md`.

## Where things are

- `src/calc/data.ts`: airports, speeds and distance tables
- `src/calc/`: all calculations and their tests, with no UI code
- `src/`: the screens
- `src-tauri/`: windows, settings files and clipboard

Settings are kept in the `nz.as.astools` folder: `%APPDATA%` on Windows, `~/Library/Application Support` on macOS,
`~/.config` on Linux.

The figures are real-aircraft figures for a game, not for real flying. Poppins is used under the SIL Open Font License
(`licenses/Poppins-OFL.txt`).
