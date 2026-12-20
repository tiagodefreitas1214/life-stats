// Where the app keeps its database (ADR 0012). One function decides, and until 0.7.0 no build, debug or release,
// ever opens the installed Life Stats' folder, %APPDATA%\LifeStats: every build uses %APPDATA%\LifeStats-dev, or a
// folder given with --data, which may be neither that folder nor one holding 0.2.0's tracker.db.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

/// The database's file name: never 0.2.0's tracker.db.
pub const FILE: &str = "lifestats.sqlite";
/// Every build's folder under %APPDATA% until 0.7.0. Moving to the real one is a named 0.7.0 task.
pub const FOLDER: &str = "LifeStats-dev";
/// The installed Life Stats' folder, and the copies its import kept (LifeStats-before-import-…): never opened.
const REAL: &str = "lifestats";
const REAL_COPIES: &str = "lifestats-before-import-";

/// The folder the database goes in: `--data DIR` (or `--data=DIR`) when given, otherwise %APPDATA%\LifeStats-dev.
/// A refused folder gives a message the user can act on.
pub fn data_folder(
    args: impl IntoIterator<Item = OsString>,
    appdata: Option<PathBuf>,
    cwd: &Path,
) -> Result<PathBuf, String> {
    let appdata = appdata
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or("Windows didn't say where apps keep their data (APPDATA isn't set).")?;
    let Some(dir) = chosen(args)? else {
        return Ok(appdata.join(FOLDER));
    };
    let dir = if dir.is_absolute() {
        dir
    } else {
        cwd.join(dir)
    };
    if is_real_folder(&dir, &appdata) {
        return Err(format!(
            "Life Stats won't use {}: it belongs to the installed Life Stats, which this version never opens. \
             Choose another folder with --data.",
            dir.display()
        ));
    }
    if dir.join("tracker.db").exists() {
        return Err(format!(
            "Life Stats won't use {}: it holds a tracker.db, a log from Life Stats 0.2.0 or earlier, which this \
             version never opens. Choose an empty folder or a new one with --data.",
            dir.display()
        ));
    }
    Ok(dir)
}

/// The folder after `--data`, if any. The last one counts.
fn chosen(args: impl IntoIterator<Item = OsString>) -> Result<Option<PathBuf>, String> {
    let mut args = args.into_iter();
    let mut found = None;
    while let Some(arg) = args.next() {
        if arg == "--data" {
            let dir = args
                .next()
                .ok_or("--data needs a folder after it, such as --data C:\\Temp\\life-stats")?;
            found = Some(PathBuf::from(dir));
        } else if let Some(dir) = arg.to_str().and_then(|a| a.strip_prefix("--data=")) {
            found = Some(PathBuf::from(dir));
        }
    }
    Ok(found)
}

/// Whether `dir` is %APPDATA%\LifeStats, a LifeStats-before-import-… copy, or a folder inside either, however it is
/// written: in another case, with / or a trailing \, through . or .., or through a link that leads there.
fn is_real_folder(dir: &Path, appdata: &Path) -> bool {
    let (dir, base) = (key(dir), key(appdata));
    let Some(rest) = dir.strip_prefix(&base).and_then(|r| r.strip_prefix('\\')) else {
        return false;
    };
    let first = rest.split('\\').next().unwrap_or_default();
    first == REAL || first.starts_with(REAL_COPIES)
}

/// A path as one comparable string: absolute, in lower case, with backslashes and no trailing one, and real as far as
/// it exists. The deepest folder that exists is resolved (links followed, 8.3 short names such as RUNNER~1 made long)
/// and the parts not made yet are added back, so a folder spelled two ways gives one key even before it exists.
fn key(path: &Path) -> String {
    let full = std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf());
    let mut resolved = full.clone();
    let mut missing = Vec::new();
    let mut at = Some(full.as_path());
    while let Some(dir) = at {
        if let Ok(real) = std::fs::canonicalize(dir) {
            resolved = missing
                .iter()
                .rev()
                .fold(real, |p: PathBuf, part| p.join(part));
            break;
        }
        let Some(name) = dir.file_name() else { break };
        missing.push(name);
        at = dir.parent();
    }
    let text = resolved.to_string_lossy().replace('/', "\\");
    let text = text.strip_prefix(r"\\?\").unwrap_or(&text);
    text.trim_end_matches('\\').to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A new empty folder for one test, deleted when the test ends. It plays %APPDATA%: nothing here touches the
    /// real one.
    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Self {
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let dir = std::env::temp_dir().join(format!(
                "lifestats-place-{name}-{}-{nanos}",
                std::process::id()
            ));
            std::fs::create_dir_all(&dir).unwrap();
            Temp(dir)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn args(list: &[&str]) -> Vec<OsString> {
        list.iter().map(OsString::from).collect()
    }

    fn folder(list: &[&str], appdata: &Path) -> Result<PathBuf, String> {
        data_folder(args(list), Some(appdata.to_path_buf()), appdata)
    }

    #[test]
    fn no_build_resolves_to_the_installed_apps_folder() {
        let appdata = Temp::new("default");
        let chosen = folder(&[], &appdata.0).unwrap();
        assert_eq!(chosen, appdata.0.join("LifeStats-dev"));
        assert!(!is_real_folder(&chosen, &appdata.0));
        assert_ne!(key(&chosen), key(&appdata.0.join("LifeStats")));
        assert_ne!(FILE, "tracker.db");
    }

    #[test]
    fn data_refuses_the_installed_apps_folder_however_it_is_written() {
        let appdata = Temp::new("real");
        let real = appdata.0.join("LifeStats");
        std::fs::create_dir_all(&real).unwrap();
        std::fs::create_dir_all(
            appdata
                .0
                .join("LifeStats-before-import-2026-12-01T10-00-00"),
        )
        .unwrap();
        let base = appdata.0.to_string_lossy().to_string();
        for written in [
            format!("{base}\\LifeStats"),
            format!("{base}\\lifestats\\"),
            format!("{base}/LIFESTATS"),
            format!("{base}\\LifeStats-dev\\..\\LifeStats"),
            format!("{base}\\LifeStats\\backups"),
            format!("{base}\\LifeStats-before-import-2026-12-01T10-00-00"),
        ] {
            let refused = folder(&["--data", &written], &appdata.0);
            assert!(refused.is_err(), "{written} was accepted");
            assert!(
                folder(&[&format!("--data={written}")], &appdata.0).is_err(),
                "--data={written} was accepted"
            );
        }
        assert!(
            folder(&["--data", "LifeStats"], &appdata.0).is_err(),
            "relative to the working folder"
        );
    }

    #[test]
    fn data_refuses_a_folder_holding_a_tracker_db() {
        let place = Temp::new("old-log");
        std::fs::write(place.0.join("tracker.db"), b"").unwrap();
        let refused = folder(&["--data", &place.0.to_string_lossy()], &place.0).unwrap_err();
        assert!(refused.contains("tracker.db"), "{refused}");
    }

    #[test]
    fn data_takes_any_other_folder() {
        let appdata = Temp::new("other");
        let other = appdata.0.join("somewhere").join("else");
        assert_eq!(
            folder(&["--data", &other.to_string_lossy()], &appdata.0).unwrap(),
            other
        );
        assert_eq!(
            folder(&["--data", "here"], &appdata.0).unwrap(),
            appdata.0.join("here")
        );
        assert!(folder(&["--data"], &appdata.0)
            .unwrap_err()
            .contains("needs a folder"));
    }

    #[test]
    fn without_appdata_nothing_is_chosen() {
        assert!(data_folder(args(&[]), None, Path::new(".")).is_err());
        assert!(data_folder(args(&[]), Some(PathBuf::new()), Path::new(".")).is_err());
    }
}
