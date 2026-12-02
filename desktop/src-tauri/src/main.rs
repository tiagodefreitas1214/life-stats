// Life Stats for Windows: a window around the Life Stats server (lifestats-server.exe, a sidecar).
//
// On start the window shows a loading page while the server starts on a free port; once /api/health answers,
// the window loads the page from the server. On close the server is stopped and nothing is left running.
// The page served by the server gets no access to the app's native functions (no IPC): until Phase 4 replaces
// the server, everything native lives here in Rust.

// A release build has no console window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod http;
mod import;
mod sidecar;

use std::path::PathBuf;
use std::sync::atomic::{AtomicU16, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use sidecar::{Options, Server, StartError};

const MAIN: &str = "main";

fn main() {
    let options = Options::parse(std::env::args_os().skip(1), cfg!(debug_assertions));
    let server = Arc::new(Server::default());
    let port = Arc::new(AtomicU16::new(0)); // 0 until the server answers

    let setup_server = server.clone();
    let menu_port = port.clone();
    let app = tauri::Builder::default()
        // First, so a second launch hands over to the running app before anything else starts.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| focus_main(app)))
        .plugin(tauri_plugin_dialog::init())
        .menu(import::menu)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            import::IMPORT => {
                if let Some(window) = app.get_webview_window(MAIN) {
                    let (app, p) = (app.clone(), menu_port.load(Ordering::SeqCst));
                    std::thread::spawn(move || import::run(app, window, (p != 0).then_some(p)));
                }
            }
            import::QUIT => app.exit(0),
            _ => {}
        })
        .setup(move |app| {
            let window = main_window(app.handle(), port.clone())?;
            std::thread::spawn(move || start_server(window, setup_server, port, options));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Life Stats couldn't open its window");

    app.run(move |_app, event| {
        if let RunEvent::Exit = event {
            server.stop();
        }
    });
}

/// The window, showing the loading page until the server answers.
fn main_window(app: &AppHandle, port: Arc<AtomicU16>) -> tauri::Result<WebviewWindow> {
    let title = app.config().product_name.clone().unwrap_or_else(|| "Life Stats".into());
    WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(1280.0, 860.0)
        .min_inner_size(720.0, 520.0)
        .center()
        .on_navigation(move |url| navigation_allowed(url, port.load(Ordering::SeqCst)))
        .build()
}

/// The window may show the app's own pages and the page of its own server, nothing else.
fn navigation_allowed(url: &Url, server_port: u16) -> bool {
    match (url.scheme(), url.host_str()) {
        ("tauri", _) => true,
        ("http" | "https", Some("tauri.localhost")) => true, // the app's own pages on Windows
        ("http", Some("localhost" | "127.0.0.1")) => server_port != 0 && url.port() == Some(server_port),
        _ => false,
    }
}

/// Starts the server off the window's thread, then shows its page, or the error page when it doesn't answer.
fn start_server(window: WebviewWindow, server: Arc<Server>, port: Arc<AtomicU16>, options: Options) {
    match server.start(&sidecar::server_exe(), &options) {
        Ok(p) => {
            port.store(p, Ordering::SeqCst);
            if let Ok(url) = Url::parse(&format!("http://localhost:{p}/")) {
                let _ = window.navigate(url);
            }
        }
        Err(StartError::Closing) => {}
        Err(err) => {
            server.stop(); // nothing half-started is left running
            let home = std::env::var_os("USERPROFILE").map(PathBuf::from);
            show_error(&window, &err.reason(), options.log_path(std::env::var_os("APPDATA"), home));
        }
    }
}

/// The app's error page, with the reason and where the log is.
fn show_error(window: &WebviewWindow, reason: &str, log: Option<PathBuf>) {
    let Ok(mut url) = window.url() else { return };
    url.set_path("/error.html");
    url.set_query(None);
    {
        let mut query = url.query_pairs_mut();
        query.append_pair("reason", reason);
        if let Some(log) = log {
            query.append_pair("log", &log.to_string_lossy());
        }
    }
    let _ = window.navigate(url);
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

    fn allowed(url: &str, port: u16) -> bool {
        navigation_allowed(&Url::parse(url).unwrap(), port)
    }

    #[test]
    fn the_window_shows_only_its_own_pages_and_its_own_server() {
        assert!(allowed("http://tauri.localhost/index.html", 0));
        assert!(allowed("http://tauri.localhost/error.html?reason=x", 51234));
        assert!(allowed("tauri://localhost/index.html", 0));
        assert!(allowed("http://localhost:51234/", 51234));
        assert!(allowed("http://127.0.0.1:51234/#stats", 51234));
        assert!(!allowed("http://localhost:51234/", 0), "not before the server has answered");
        assert!(!allowed("http://localhost:8765/", 51234), "not another server on this computer");
        assert!(!allowed("https://example.com/", 51234));
        assert!(!allowed("file:///C:/Windows/win.ini", 51234));
    }
}
