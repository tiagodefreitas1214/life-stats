//! File > Import from a folder…: brings a Life Stats data folder (an old data/, say) into the folder the app uses.
//!
//! The server does the work (POST /api/import, see import_folder in lifestats.py): it checks the folder, backs up
//! the folder in use, copies, and compares the counts. This module is the native side: the menu, the folder picker,
//! the confirmation that shows the counts, and the result. It all runs in Rust: the page never gets access to the
//! app (ADR 0009). Until Phase 4 brings the import into the app itself.

use serde::Deserialize;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Runtime, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

use crate::http;

pub const IMPORT: &str = "import";
pub const QUIT: &str = "quit";
const TITLE: &str = "Import from a folder";

/// Days logged, timeline events and skipped values, as the server counts them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub struct Counts {
    pub days: u64,
    pub events: u64,
    pub skipped: u64,
}

/// The server's answer to a check: what the folder holds, and what Life Stats holds now.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Check {
    pub from: String,
    pub source: Counts,
    pub target: Counts,
    #[serde(rename = "targetHasData")]
    pub target_has_data: bool,
}

/// The server's answer to an import.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Done {
    pub source: Counts,
    pub target: Counts,
    #[serde(rename = "match")]
    pub matches: bool,
    pub backup: String,
}

fn plural(n: u64, one: &str, many: &str) -> String {
    format!("{n} {}", if n == 1 { one } else { many })
}

/// "3 days, 1 timeline event and 2 skipped values".
pub fn counts_text(c: &Counts) -> String {
    format!("{}, {} and {}", plural(c.days, "day", "days"), plural(c.events, "timeline event", "timeline events"),
            plural(c.skipped, "skipped value", "skipped values"))
}

/// The question asked before anything is copied.
pub fn confirm_text(check: &Check) -> String {
    let mut text = format!(
        "Import {} from\n{}\n\ntogether with its metrics, settings and backups? That folder itself is not changed.",
        counts_text(&check.source), check.from);
    if check.target_has_data {
        text.push_str(&format!(
            "\n\nLife Stats already holds {}. They will be replaced. A copy of them is kept first, next to the data folder.",
            counts_text(&check.target)));
    } else {
        text.push_str("\n\nLife Stats holds no data yet, so nothing is replaced. A copy of its folder is kept first anyway.");
    }
    text
}

/// The result: whether the counts match, and where the earlier data was kept. Returns (all well, text).
pub fn result_text(done: &Done) -> (bool, String) {
    if done.matches {
        (true, format!("Imported {}. The counts match the folder.\n\nWhat Life Stats held before is kept in\n{}",
                       counts_text(&done.target), done.backup))
    } else {
        (false, format!("The counts don't match: the folder has {}, Life Stats now has {}.\n\nNothing was deleted: \
                         the folder is unchanged, and what Life Stats held before is kept in\n{}",
                        counts_text(&done.source), counts_text(&done.target), done.backup))
    }
}

/// The server's error message ({"error": "..."}) as a sentence, or a general one.
pub fn error_text(body: &str) -> String {
    let message = serde_json::from_str::<serde_json::Value>(body).ok()
        .and_then(|v| v["error"].as_str().map(str::to_owned))
        .unwrap_or_else(|| "Life Stats couldn't import that folder".into());
    let mut chars = message.chars();
    let first = chars.next().map(|c| c.to_uppercase().collect::<String>()).unwrap_or_default();
    let mut text = first + chars.as_str();
    if !text.ends_with('.') {
        text.push('.');
    }
    text
}

/// The window's menu: File > Import from a folder…, Quit.
pub fn menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let import = MenuItem::with_id(app, IMPORT, "Import from a folder…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit", true, Some("CmdOrCtrl+Q"))?;
    let file = Submenu::with_items(app, "File", true, &[&import, &PredefinedMenuItem::separator(app)?, &quit])?;
    Menu::with_items(app, &[&file])
}

fn tell<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>, kind: MessageDialogKind, text: String) {
    app.dialog().message(text).title(TITLE).kind(kind).parent(window).blocking_show();
}

/// The whole import, from the folder picker to the reloaded page. It waits for dialogs, so it runs on a thread
/// of its own. `port` is the server's, or None while it is still starting.
pub fn run<R: Runtime>(app: AppHandle<R>, window: WebviewWindow<R>, port: Option<u16>) {
    let Some(port) = port else {
        return tell(&app, &window, MessageDialogKind::Info, "Life Stats is still starting. Try again in a moment.".into());
    };
    let picked = app.dialog().file().set_title("Choose the Life Stats data folder to import").set_parent(&window)
        .blocking_pick_folder();
    let Some(folder) = picked.and_then(|p| p.into_path().ok()) else { return };

    let body = serde_json::json!({ "from": folder, "check": true }).to_string();
    let check: Check = match http::request(port, "POST", "/api/import", Some(&body), Duration::from_secs(30)) {
        Ok(res) if res.status == 200 => match serde_json::from_str(&res.body) {
            Ok(check) => check,
            Err(e) => return tell(&app, &window, MessageDialogKind::Error, format!("The server's answer can't be read ({e}).")),
        },
        Ok(res) => return tell(&app, &window, MessageDialogKind::Error, error_text(&res.body)),
        Err(e) => return tell(&app, &window, MessageDialogKind::Error, format!("Life Stats' server didn't answer ({e}).")),
    };

    let (kind, ok) = if check.target_has_data {
        (MessageDialogKind::Warning, "Replace and import")
    } else {
        (MessageDialogKind::Info, "Import")
    };
    let go = app.dialog().message(confirm_text(&check)).title(TITLE).kind(kind).parent(&window)
        .buttons(MessageDialogButtons::OkCancelCustom(ok.into(), "Cancel".into()))
        .blocking_show();
    if !go {
        return;
    }

    let body = serde_json::json!({ "from": check.from, "overwrite": check.target_has_data }).to_string();
    match http::request(port, "POST", "/api/import", Some(&body), Duration::from_secs(300)) {
        Ok(res) if res.status == 200 => {
            let _ = window.eval("location.reload()"); // show the imported data straight away
            match serde_json::from_str::<Done>(&res.body) {
                Ok(done) => {
                    let (well, text) = result_text(&done);
                    tell(&app, &window, if well { MessageDialogKind::Info } else { MessageDialogKind::Warning }, text);
                }
                Err(e) => tell(&app, &window, MessageDialogKind::Warning,
                               format!("The import ran, but its result can't be read ({e}). Check your data before logging.")),
            }
        }
        Ok(res) => tell(&app, &window, MessageDialogKind::Error, error_text(&res.body)),
        Err(e) => tell(&app, &window, MessageDialogKind::Error, format!("Life Stats' server didn't answer ({e}).")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn counts(days: u64, events: u64, skipped: u64) -> Counts {
        Counts { days, events, skipped }
    }

    #[test]
    fn counts_read_as_words() {
        assert_eq!(counts_text(&counts(412, 37, 15)), "412 days, 37 timeline events and 15 skipped values");
        assert_eq!(counts_text(&counts(1, 1, 1)), "1 day, 1 timeline event and 1 skipped value");
        assert_eq!(counts_text(&counts(0, 0, 0)), "0 days, 0 timeline events and 0 skipped values");
    }

    #[test]
    fn the_confirmation_shows_the_counts_and_what_is_replaced() {
        let check: Check = serde_json::from_str(r#"{"from": "C:\\old\\data", "source": {"days": 43, "events": 6, "skipped": 2},
            "target": {"days": 0, "events": 0, "skipped": 0}, "targetHasData": false}"#).unwrap();
        let text = confirm_text(&check);
        assert!(text.contains("43 days, 6 timeline events and 2 skipped values"), "{text}");
        assert!(text.contains(r"C:\old\data") && text.contains("not changed") && text.contains("nothing is replaced"), "{text}");

        let check = Check { target_has_data: true, target: counts(3, 0, 1), ..check };
        let text = confirm_text(&check);
        assert!(text.contains("already holds 3 days, 0 timeline events and 1 skipped value") && text.contains("replaced"), "{text}");
    }

    #[test]
    fn the_result_says_whether_the_counts_match() {
        let done: Done = serde_json::from_str(r#"{"from": "x", "source": {"days": 43, "events": 6, "skipped": 2},
            "target": {"days": 43, "events": 6, "skipped": 2}, "match": true, "backup": "C:\\a\\LifeStats-before-import-1",
            "backupsCopied": 31}"#).unwrap();
        let (well, text) = result_text(&done);
        assert!(well && text.contains("Imported 43 days") && text.contains("LifeStats-before-import-1"), "{text}");
        let (well, text) = result_text(&Done { matches: false, target: counts(42, 6, 2), ..done });
        assert!(!well && text.contains("don't match") && text.contains("Nothing was deleted"), "{text}");
    }

    #[test]
    fn server_errors_become_sentences() {
        assert_eq!(error_text(r#"{"error": "there is no folder at C:\\x"}"#), r"There is no folder at C:\x.");
        assert_eq!(error_text(r#"{"error": "Already ends with a stop."}"#), "Already ends with a stop.");
        assert_eq!(error_text("garbage"), "Life Stats couldn't import that folder.");
    }
}
