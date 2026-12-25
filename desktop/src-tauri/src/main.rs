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

/// The page's size when the window opens, and the smallest it can be made, in logical pixels (at Windows' scale).
const OPENS_AT: Size = (1280.0, 860.0);
const SMALLEST: Size = (720.0, 520.0);
/// What the window's own borders and title bar take around the page.
const FRAME: Size = (16.0, 40.0);
/// A width and a height.
type Size = (f64, f64);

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
    let room = app.primary_monitor()?.map(|screen| {
        let free = screen
            .work_area()
            .size
            .to_logical::<f64>(screen.scale_factor());
        (free.width, free.height)
    });
    let (size, smallest) = window_sizes(room);
    WebviewWindowBuilder::new(app, MAIN, WebviewUrl::App("index.html".into()))
        .title(title)
        .inner_size(size.0, size.1)
        .min_inner_size(smallest.0, smallest.1)
        .center()
        .on_navigation(move |url| navigation_allowed(url, dev.as_ref()))
        .build()?;
    Ok(())
}

/// The page's size as the window opens, and its smallest one, on a screen with this much room (the taskbar left out):
/// never more than fits with the window's frame around it, so with Windows at 150% the title bar and the foot of the
/// page are both on the screen. With no screen to ask, the sizes meant for a large one.
fn window_sizes(room: Option<Size>) -> (Size, Size) {
    let Some(room) = room else {
        return (OPENS_AT, SMALLEST);
    };
    let fitted = |wanted: Size| {
        (
            wanted.0.min(room.0 - FRAME.0),
            wanted.1.min(room.1 - FRAME.1),
        )
    };
    (fitted(OPENS_AT), fitted(SMALLEST))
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

    /// The room on a screen in logical pixels: its size, less the taskbar's 48, at Windows' scale.
    fn room(width: f64, height: f64, scale: f64) -> Option<Size> {
        Some((width / scale, height / scale - 48.0))
    }

    #[test]
    fn a_large_screen_gets_the_window_as_it_is_meant() {
        assert_eq!(
            window_sizes(room(1920.0, 1080.0, 1.0)),
            (OPENS_AT, SMALLEST)
        );
        assert_eq!(
            window_sizes(room(3840.0, 2160.0, 2.0)),
            (OPENS_AT, SMALLEST)
        );
        assert_eq!(window_sizes(None), (OPENS_AT, SMALLEST));
    }

    #[test]
    fn the_window_never_opens_larger_than_the_screen() {
        // Laptops as they are sold: Full HD at 125% and 150%, the smaller screens, and the largest text Windows offers.
        for (width, height) in [
            (1920.0, 1080.0),
            (1920.0, 1200.0),
            (1366.0, 768.0),
            (1280.0, 720.0),
            (2560.0, 1440.0),
        ] {
            for scale in [1.0, 1.25, 1.5, 1.75, 2.0] {
                let room = room(width, height, scale).unwrap();
                let (size, smallest) = window_sizes(Some(room));
                let where_ = format!("{width}x{height} at {scale}");
                for (page, frame, room) in [
                    (size.0, FRAME.0, room.0),
                    (size.1, FRAME.1, room.1),
                    (smallest.0, FRAME.0, room.0),
                    (smallest.1, FRAME.1, room.1),
                ] {
                    assert!(
                        page > 0.0 && page + frame <= room,
                        "{where_}: {page} in {room}"
                    );
                }
                assert!(
                    smallest.0 <= size.0 && smallest.1 <= size.1,
                    "{where_}: the smallest is larger"
                );
                assert!(
                    size.0 <= OPENS_AT.0 && size.1 <= OPENS_AT.1,
                    "{where_}: larger than meant"
                );
            }
        }
        // Full HD at 150%: 1280 x 720 logical pixels, 672 without the taskbar.
        assert_eq!(
            window_sizes(room(1920.0, 1080.0, 1.5)),
            ((1264.0, 632.0), SMALLEST)
        );
    }

    #[test]
    fn a_debug_build_needs_the_dev_identifier() {
        assert!(identifier_fits("com.tiagodefreitas.lifestats.dev", true));
        assert!(!identifier_fits("com.tiagodefreitas.lifestats", true));
        assert!(identifier_fits("com.tiagodefreitas.lifestats", false));
    }
}
