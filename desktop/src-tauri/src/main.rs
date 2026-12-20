// Life Stats for Windows: one window showing the page (web/dist), which keeps the log in a SQLite file of its own
// (ADR 0012). The page reaches native code only through two commands, db_query and db_batch (db.rs), which the one
// capability file allows; place.rs decides where the file lives.

// A release build has no console window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod place;

use std::path::PathBuf;

use serde_json::{Map, Value};
use tauri::{AppHandle, Manager, RunEvent, State, Url, WebviewUrl, WebviewWindowBuilder};

use db::{Database, DbError, Param, Statement};

const MAIN: &str = "main";

fn main() {
    let cwd = std::env::current_dir().unwrap_or_default();
    let folder = place::data_folder(
        std::env::args_os().skip(1),
        std::env::var_os("APPDATA").map(PathBuf::from),
        &cwd,
    );
    let app = tauri::Builder::default()
        // First, so a second launch hands over to the running app before anything else starts.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| focus_main(app)))
        .manage(Database::new(folder))
        .invoke_handler(tauri::generate_handler![db_query, db_batch])
        .setup(|app| {
            let identifier = &app.config().identifier;
            if !identifier_fits(identifier, cfg!(debug_assertions)) {
                return Err(format!(
                    "This debug build has the identifier {identifier}, the installed app's. Start it with `npm run dev` \
                     in desktop/, which gives it its own (tauri.dev.conf.json)."
                )
                .into());
            }
            main_window(app.handle())?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Life Stats couldn't open its window");
    app.run(|app, event| {
        if let RunEvent::Exit = event {
            app.state::<Database>().close();
        }
    });
}

/// A read, outside any transaction: the rows as objects keyed by column name.
#[tauri::command(async)]
fn db_query(
    db: State<'_, Database>,
    sql: String,
    params: Option<Vec<Param>>,
) -> Result<Vec<Map<String, Value>>, DbError> {
    db.query(&sql, &params.unwrap_or_default())
}

/// Every statement in one transaction, committed whole or rolled back whole.
#[tauri::command(async)]
fn db_batch(db: State<'_, Database>, statements: Vec<Statement>) -> Result<(), DbError> {
    db.batch(&statements)
}

/// A debug build runs as "Life Stats (dev)", with an identifier of its own, so its single instance and its WebView
/// folder never meet the installed app's (ADR 0012).
fn identifier_fits(identifier: &str, debug: bool) -> bool {
    !debug || identifier.ends_with(".dev")
}

/// The window, on the page: web/dist in a build, the page's dev server under `npm run dev`.
fn main_window(app: &AppHandle) -> tauri::Result<()> {
    let title = app
        .config()
        .product_name
        .clone()
        .unwrap_or_else(|| "Life Stats".into());
    let dev = if tauri::is_dev() {
        app.config().build.dev_url.clone()
    } else {
        None
    };
    WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(1280.0, 860.0)
        .min_inner_size(720.0, 520.0)
        .center()
        .on_navigation(move |url| navigation_allowed(url, dev.as_ref()))
        .build()?;
    Ok(())
}

/// The window may show the app's own page, or the dev server's under `npm run dev`, and nothing else: no other site,
/// no file, no other server on this computer.
fn navigation_allowed(url: &Url, dev: Option<&Url>) -> bool {
    match (url.scheme(), url.host_str()) {
        ("tauri", _) => true,
        ("http" | "https", Some("tauri.localhost")) => true, // the app's own page on Windows
        _ => dev.is_some_and(|dev| dev.origin() == url.origin()),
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

    fn allowed(url: &str, dev: Option<&str>) -> bool {
        let dev = dev.map(|d| Url::parse(d).unwrap());
        navigation_allowed(&Url::parse(url).unwrap(), dev.as_ref())
    }

    #[test]
    fn the_window_shows_only_its_own_page() {
        assert!(allowed("http://tauri.localhost/index.html", None));
        assert!(allowed("https://tauri.localhost/index.html#stats", None));
        assert!(allowed("tauri://localhost/index.html", None));
        assert!(
            !allowed("http://localhost:5173/", None),
            "the dev server only under npm run dev"
        );
        assert!(
            !allowed("http://localhost:8765/", None),
            "not a server on this computer"
        );
        assert!(!allowed("https://example.com/", None));
        assert!(
            !allowed("https://tauri.localhost.example.com/", None),
            "not a look-alike host"
        );
        assert!(!allowed("file:///C:/Windows/win.ini", None));
    }

    #[test]
    fn under_npm_run_dev_the_dev_server_too_and_only_it() {
        let dev = Some("http://localhost:5173");
        assert!(allowed("http://localhost:5173/", dev));
        assert!(allowed("http://localhost:5173/#stats&range=all", dev));
        assert!(
            !allowed("http://localhost:5174/", dev),
            "another port is another server"
        );
        assert!(!allowed("http://127.0.0.1:8765/", dev));
        assert!(!allowed("https://example.com/", dev));
    }

    #[test]
    fn a_debug_build_needs_the_dev_identifier() {
        assert!(identifier_fits("com.tiagodefreitas.lifestats.dev", true));
        assert!(!identifier_fits("com.tiagodefreitas.lifestats", true));
        assert!(identifier_fits("com.tiagodefreitas.lifestats", false));
    }
}
