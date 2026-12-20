// Life Stats for Windows, while it is rebuilt (Phase 4): one window that shows the app's own page, which says so.
// The Python server it used to start is gone (step 4.4b). Step 4.5 opens the page (web/dist) here, on its own
// database, through two storage commands (ADR 0012).

// A release build has no console window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const MAIN: &str = "main";

fn main() {
    tauri::Builder::default()
        // First, so a second launch hands over to the running app before anything else starts.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| focus_main(app)))
        .setup(|app| {
            main_window(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Life Stats couldn't open its window");
}

/// The window, on the app's own page.
fn main_window(app: &AppHandle) -> tauri::Result<()> {
    let title = app.config().product_name.clone().unwrap_or_else(|| "Life Stats".into());
    WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(1280.0, 860.0)
        .min_inner_size(720.0, 520.0)
        .center()
        .on_navigation(navigation_allowed)
        .build()?;
    Ok(())
}

/// The window may show the app's own pages and nothing else: no other site, no file, no server on this computer.
fn navigation_allowed(url: &Url) -> bool {
    match (url.scheme(), url.host_str()) {
        ("tauri", _) => true,
        ("http" | "https", Some("tauri.localhost")) => true, // the app's own pages on Windows
        _ => false,
    }
}

/// A second launch brings the window that is already open to the front.
fn focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn allowed(url: &str) -> bool {
        navigation_allowed(&Url::parse(url).unwrap())
    }

    #[test]
    fn the_window_shows_only_its_own_pages() {
        assert!(allowed("http://tauri.localhost/index.html"));
        assert!(allowed("https://tauri.localhost/index.html#stats"));
        assert!(allowed("tauri://localhost/index.html"));
        assert!(!allowed("http://localhost:8765/"), "not a server on this computer");
        assert!(!allowed("http://127.0.0.1:51234/"), "not a server on this computer");
        assert!(!allowed("https://example.com/"));
        assert!(!allowed("https://tauri.localhost.example.com/"), "not a look-alike host");
        assert!(!allowed("file:///C:/Windows/win.ini"));
    }
}
