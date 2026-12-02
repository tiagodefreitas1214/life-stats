//! Starting and stopping lifestats-server.exe, the Life Stats server that runs inside the app.
//!
//! The server picks a free port (`--port 0`) and writes `{"port": N, "pid": P}` to a port file once it
//! listens; the app waits for that file, then for `/api/health`, and only then shows the page. On close it
//! asks the server to stop, and ends its processes if it hasn't within a few seconds. The server also
//! watches the app (`--parent-pid`), so it stops by itself even when the app is killed.

use serde::Deserialize;
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use crate::http;

/// How long the server gets to answer after it was started (it unpacks itself first, about 1–2 s).
pub const START_TIMEOUT: Duration = Duration::from_secs(20);
/// How long a stopping server gets to finish before its processes are ended.
pub const STOP_GRACE: Duration = Duration::from_secs(5);
const POLL: Duration = Duration::from_millis(100);
/// The sidecar's name next to the app's exe (Tauri drops the target triple when it copies it there).
pub const SERVER_EXE: &str = "lifestats-server.exe";

/// Which data the server opens, from the app's own command line.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Options {
    /// `--data DIR`: a data folder of its own, as the tests use.
    pub data: Option<PathBuf>,
    /// `--demo`: made-up data in a temporary folder.
    pub demo: bool,
}

impl Options {
    /// Reads `--data DIR` (or `--data=DIR`) and `--demo`; anything else is ignored. `--demo` wins over `--data`.
    /// A debug build opens the demo unless a data folder is given, so a development run never reaches the
    /// real log in %APPDATA%\LifeStats.
    pub fn parse<I: IntoIterator<Item = OsString>>(args: I, debug_build: bool) -> Options {
        let mut opts = Options::default();
        let mut args = args.into_iter();
        while let Some(arg) = args.next() {
            let text = arg.to_string_lossy().into_owned();
            if text == "--demo" {
                opts.demo = true;
            } else if text == "--data" {
                opts.data = args.next().map(PathBuf::from);
            } else if let Some(dir) = text.strip_prefix("--data=") {
                opts.data = Some(PathBuf::from(dir));
            }
        }
        if opts.demo {
            opts.data = None;
        } else if opts.data.is_none() && debug_build {
            opts.demo = true;
        }
        opts
    }

    /// The server's command line: a free port, the port file, the app to watch, no browser, and the data.
    pub fn server_args(&self, port_file: &Path, parent_pid: u32) -> Vec<OsString> {
        let mut args: Vec<OsString> = vec!["--port".into(), "0".into(), "--port-file".into(), port_file.into(),
                                           "--parent-pid".into(), parent_pid.to_string().into(), "--no-browser".into()];
        if self.demo {
            args.push("--demo".into());
        } else if let Some(dir) = &self.data {
            args.push("--data".into());
            args.push(dir.into());
        }
        args
    }

    /// Where the server writes its log, for the error page: the same folder the server picks
    /// (lifestats.py, default_data_dir). None for the demo, whose temporary folder goes with it.
    pub fn log_path(&self, appdata: Option<OsString>, home: Option<PathBuf>) -> Option<PathBuf> {
        if self.demo {
            return None;
        }
        let dir = match &self.data {
            Some(dir) => dir.clone(),
            None => appdata.map(PathBuf::from).or_else(|| home.map(|h| h.join("AppData").join("Roaming")))?.join("LifeStats"),
        };
        Some(dir.join("tracker.log"))
    }
}

/// What the server writes to its port file once it listens.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub struct PortInfo {
    pub port: u16,
    /// The process that runs the server's code (the packaged exe runs as two processes).
    pub pid: u32,
}

/// Reads a port file. The server writes it whole (a temporary file renamed into place), but a file that
/// doesn't parse is reported rather than trusted.
pub fn parse_port_file(text: &str) -> Result<PortInfo, String> {
    let info: PortInfo = serde_json::from_str(text).map_err(|e| format!("the port file can't be read: {e}"))?;
    if info.port == 0 || info.pid == 0 {
        return Err("the port file names port or process 0".into());
    }
    Ok(info)
}

/// Why the server couldn't be started, in words the error page can show.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StartError {
    Missing(PathBuf),
    Spawn(String),
    Exited(Option<i32>),
    NoPortFile,
    NoAnswer { wrong_app: bool },
    Closing,
}

impl StartError {
    pub fn reason(&self) -> String {
        let secs = START_TIMEOUT.as_secs();
        match self {
            StartError::Missing(path) => format!(
                "Its server program is missing ({}). Installing Life Stats again puts it back.", path.display()),
            StartError::Spawn(e) => format!(
                "Windows didn't start its server program ({e}). A virus scanner may have blocked lifestats-server.exe."),
            StartError::Exited(Some(code)) => format!("Its server stopped right after starting (exit code {code})."),
            StartError::Exited(None) => "Its server stopped right after starting.".into(),
            StartError::NoPortFile => format!("Its server didn't start within {secs} seconds."),
            StartError::NoAnswer { wrong_app: false } => format!("Its server started but didn't answer within {secs} seconds."),
            StartError::NoAnswer { wrong_app: true } => "Another program answered in place of its server.".into(),
            StartError::Closing => "Life Stats was closed while it was starting.".into(),
        }
    }
}

/// Waits for the port file until `deadline`. `exited` says whether the server has already stopped (and how).
pub fn wait_for_port_file(path: &Path, deadline: Instant, mut exited: impl FnMut() -> Option<Option<i32>>)
                          -> Result<PortInfo, StartError> {
    loop {
        if let Ok(info) = fs::read_to_string(path).map_err(|e| e.to_string()).and_then(|t| parse_port_file(&t)) {
            return Ok(info);
        }
        if let Some(code) = exited() {
            return Err(StartError::Exited(code));
        }
        if Instant::now() >= deadline {
            return Err(StartError::NoPortFile);
        }
        thread::sleep(POLL);
    }
}

/// Whether a /api/health answer comes from a Life Stats server.
pub fn is_life_stats(res: &http::Response) -> bool {
    res.status == 200
        && serde_json::from_str::<serde_json::Value>(&res.body)
            .map(|v| v["app"] == "life-stats" && v["ok"] == true)
            .unwrap_or(false)
}

/// Asks /api/health until a Life Stats server answers or `deadline` passes. Each request gets at most 2 s,
/// so a server that accepts the connection but never answers can't hold the app past the deadline.
pub fn wait_for_health(port: u16, deadline: Instant, mut exited: impl FnMut() -> Option<Option<i32>>)
                       -> Result<(), StartError> {
    let mut wrong_app = false;
    loop {
        let left = deadline.saturating_duration_since(Instant::now());
        if !left.is_zero() {
            match http::request(port, "GET", "/api/health", None, left.min(Duration::from_secs(2))) {
                Ok(res) if is_life_stats(&res) => return Ok(()),
                Ok(_) => wrong_app = true,
                Err(_) => {}
            }
        }
        if let Some(code) = exited() {
            return Err(StartError::Exited(code));
        }
        if Instant::now() >= deadline {
            return Err(StartError::NoAnswer { wrong_app });
        }
        thread::sleep(POLL);
    }
}

/// The port file for the app with this process id, in the temporary folder.
pub fn port_file_path(app_pid: u32) -> PathBuf {
    std::env::temp_dir().join("life-stats").join(format!("server-{app_pid}.json"))
}

/// The sidecar next to the app's own exe, where the installer (and `tauri dev`) put it.
pub fn server_exe() -> PathBuf {
    std::env::current_exe().map(|exe| exe.with_file_name(SERVER_EXE)).unwrap_or_else(|_| PathBuf::from(SERVER_EXE))
}

/// No console window flashes up for a program started from the app.
fn hide_window(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Ends a process and every process it started (the packaged server is two processes).
pub fn kill_tree(pid: u32) {
    #[cfg(windows)]
    {
        let _ = hide_window(Command::new("taskkill").args(["/PID", &pid.to_string(), "/T", "/F"]))
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("kill").args(["-9", &pid.to_string()]).status();
    }
}

/// Stops a server process: asks it over HTTP when its port is known and waits up to `grace`, otherwise (or
/// then) ends its process tree. Returns true when it stopped by itself.
pub fn stop_child(mut child: Child, port: Option<u16>, server_pid: Option<u32>, grace: Duration) -> bool {
    if let Some(port) = port {
        let _ = http::request(port, "POST", "/api/shutdown", Some("{}"), Duration::from_secs(2));
        let deadline = Instant::now() + grace;
        loop {
            if let Ok(Some(_)) = child.try_wait() {
                return true;
            }
            if Instant::now() >= deadline {
                break;
            }
            thread::sleep(POLL);
        }
    }
    kill_tree(child.id());
    if let Some(pid) = server_pid.filter(|&pid| pid != child.id()) {
        kill_tree(pid); // in case it no longer counts as part of the tree
    }
    let _ = child.kill();
    let _ = child.wait();
    false
}

#[derive(Default)]
struct State {
    child: Option<Child>,
    port: Option<u16>,
    server_pid: Option<u32>,
    port_file: Option<PathBuf>,
    closing: bool,
}

/// The running server, shared between the thread that starts it and the app's exit.
#[derive(Default)]
pub struct Server {
    state: Mutex<State>,
}

impl Server {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// The port the server answers on, once it does.
    #[allow(dead_code)]
    pub fn port(&self) -> Option<u16> {
        self.lock().port
    }

    /// Whether the server process has stopped, and with which exit code.
    fn exited(&self) -> Option<Option<i32>> {
        let mut state = self.lock();
        let status = state.child.as_mut()?.try_wait().ok()??;
        Some(status.code())
    }

    /// Starts the server and waits until it answers; returns its port. Blocks for up to START_TIMEOUT, so it
    /// runs on a thread of its own, never on the window's.
    pub fn start(&self, exe: &Path, opts: &Options) -> Result<u16, StartError> {
        if !exe.is_file() {
            return Err(StartError::Missing(exe.to_path_buf()));
        }
        let app_pid = std::process::id();
        let port_file = port_file_path(app_pid);
        let _ = fs::remove_file(&port_file); // one left by a crashed app with the same pid would point at nothing
        let child = hide_window(Command::new(exe).args(opts.server_args(&port_file, app_pid)))
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null())
            .spawn()
            .map_err(|e| StartError::Spawn(e.to_string()))?;
        let closing = {
            let mut state = self.lock();
            state.child = Some(child);
            state.port_file = Some(port_file.clone());
            state.closing
        };
        if closing {
            self.stop();
            return Err(StartError::Closing);
        }
        let deadline = Instant::now() + START_TIMEOUT;
        let info = wait_for_port_file(&port_file, deadline, || self.exited())?;
        {
            let mut state = self.lock();
            state.port = Some(info.port);
            state.server_pid = Some(info.pid);
        }
        wait_for_health(info.port, deadline, || self.exited())?;
        Ok(info.port)
    }

    /// Stops the server (see stop_child) and removes the port file. Safe to call more than once, and while
    /// `start` is still waiting: that start then fails and leaves nothing running.
    pub fn stop(&self) {
        let (child, port, server_pid, port_file) = {
            let mut state = self.lock();
            state.closing = true;
            (state.child.take(), state.port.take(), state.server_pid.take(), state.port_file.take())
        };
        if let Some(child) = child {
            stop_child(child, port, server_pid, STOP_GRACE);
        }
        if let Some(file) = port_file {
            let _ = fs::remove_file(file);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    fn args(list: &[&str]) -> Vec<OsString> {
        list.iter().map(OsString::from).collect()
    }

    fn temp_file(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("life-stats-test-{}-{name}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("server.json");
        let _ = fs::remove_file(&file);
        file
    }

    /// A fake server: `answer(n)` gives the whole response for the n-th connection (None: say nothing).
    fn fake_server(answer: impl Fn(usize) -> Option<String> + Send + 'static) -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        thread::spawn(move || {
            for (n, conn) in listener.incoming().enumerate() {
                let Ok(mut conn) = conn else { continue };
                let mut buf = [0u8; 2048];
                let _ = conn.read(&mut buf);
                match answer(n) {
                    Some(text) => { let _ = conn.write_all(text.as_bytes()); }
                    None => { thread::spawn(move || { thread::sleep(Duration::from_secs(10)); drop(conn); }); }
                }
            }
        });
        port
    }

    const HEALTHY: &str = "HTTP/1.0 200 OK\r\nContent-Type: application/json\r\n\r\n{\"app\": \"life-stats\", \"ok\": true}";

    #[test]
    fn options_from_the_command_line() {
        assert_eq!(Options::parse(args(&[]), false), Options::default());
        assert_eq!(Options::parse(args(&[]), true), Options { data: None, demo: true });
        let data = Options { data: Some(PathBuf::from(r"C:\tmp\x")), demo: false };
        assert_eq!(Options::parse(args(&["--data", r"C:\tmp\x"]), true), data);
        assert_eq!(Options::parse(args(&[r"--data=C:\tmp\x"]), false), data);
        assert_eq!(Options::parse(args(&["--demo"]), false), Options { data: None, demo: true });
        assert_eq!(Options::parse(args(&["--data", "x", "--demo"]), false), Options { data: None, demo: true });
        assert_eq!(Options::parse(args(&["--something-else", "--data"]), false), Options::default());
    }

    #[test]
    fn the_server_gets_a_free_port_the_port_file_and_the_app_to_watch() {
        let file = Path::new(r"C:\t\server-7.json");
        let base = args(&["--port", "0", "--port-file", r"C:\t\server-7.json", "--parent-pid", "7", "--no-browser"]);
        assert_eq!(Options::default().server_args(file, 7), base);
        let demo = Options { data: None, demo: true }.server_args(file, 7);
        assert_eq!(demo, [base.clone(), args(&["--demo"])].concat());
        let data = Options { data: Some(PathBuf::from(r"D:\d")), demo: false }.server_args(file, 7);
        assert_eq!(data, [base, args(&["--data", r"D:\d"])].concat());
    }

    #[test]
    fn the_log_is_where_the_server_keeps_its_data() {
        let appdata = Some(OsString::from(r"C:\Users\u\AppData\Roaming"));
        assert_eq!(Options::default().log_path(appdata.clone(), None),
                   Some(PathBuf::from(r"C:\Users\u\AppData\Roaming").join("LifeStats").join("tracker.log")));
        assert_eq!(Options::default().log_path(None, Some(PathBuf::from(r"C:\Users\u"))),
                   Some(PathBuf::from(r"C:\Users\u").join("AppData").join("Roaming").join("LifeStats").join("tracker.log")));
        let data = Options { data: Some(PathBuf::from(r"D:\d")), demo: false };
        assert_eq!(data.log_path(appdata.clone(), None), Some(PathBuf::from(r"D:\d").join("tracker.log")));
        assert_eq!(Options { data: None, demo: true }.log_path(appdata, None), None);
    }

    #[test]
    fn port_files() {
        assert_eq!(parse_port_file(r#"{"port": 51234, "pid": 900}"#), Ok(PortInfo { port: 51234, pid: 900 }));
        assert_eq!(parse_port_file(r#"{"pid": 900, "port": 1, "more": true}"#), Ok(PortInfo { port: 1, pid: 900 }));
        for bad in ["", "{", r#"{"port": 51234"#, r#"{"port": 51234}"#, r#"{"port": 0, "pid": 9}"#,
                    r#"{"port": 70000, "pid": 9}"#, r#"{"port": "80", "pid": 9}"#, "not json"] {
            assert!(parse_port_file(bad).is_err(), "{bad:?} must be refused");
        }
    }

    #[test]
    fn waiting_for_a_port_file_that_appears_late() {
        let file = temp_file("late");
        let writer = { let file = file.clone(); thread::spawn(move || {
            thread::sleep(Duration::from_millis(300));
            fs::write(&file, r#"{"port": 4"#).unwrap(); // half a file is never trusted
            thread::sleep(Duration::from_millis(300));
            fs::write(&file, r#"{"port": 4000, "pid": 12}"#).unwrap();
        }) };
        let got = wait_for_port_file(&file, Instant::now() + Duration::from_secs(10), || None);
        writer.join().unwrap();
        assert_eq!(got, Ok(PortInfo { port: 4000, pid: 12 }));
    }

    #[test]
    fn a_server_that_stops_before_writing_its_port_file_is_reported_at_once() {
        let file = temp_file("exited");
        let started = Instant::now();
        let got = wait_for_port_file(&file, Instant::now() + Duration::from_secs(10), || Some(Some(3)));
        assert_eq!(got, Err(StartError::Exited(Some(3))));
        assert!(started.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn no_port_file_gives_up_at_the_deadline() {
        let file = temp_file("never");
        let started = Instant::now();
        let got = wait_for_port_file(&file, Instant::now() + Duration::from_millis(500), || None);
        assert_eq!(got, Err(StartError::NoPortFile));
        assert!(started.elapsed() >= Duration::from_millis(500) && started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn health_is_awaited_until_life_stats_answers() {
        let port = fake_server(|n| Some(if n < 2 { "HTTP/1.0 503 Busy\r\n\r\n".into() } else { HEALTHY.into() }));
        assert_eq!(wait_for_health(port, Instant::now() + Duration::from_secs(10), || None), Ok(()));
    }

    #[test]
    fn another_program_on_the_port_is_not_taken_for_life_stats() {
        let port = fake_server(|_| Some("HTTP/1.0 200 OK\r\n\r\n{\"app\": \"other\", \"ok\": true}".into()));
        let got = wait_for_health(port, Instant::now() + Duration::from_millis(600), || None);
        assert_eq!(got, Err(StartError::NoAnswer { wrong_app: true }));
    }

    #[test]
    fn nothing_listening_gives_up_at_the_deadline() {
        let port = { let l = TcpListener::bind("127.0.0.1:0").unwrap(); l.local_addr().unwrap().port() };
        let started = Instant::now();
        let got = wait_for_health(port, Instant::now() + Duration::from_millis(600), || None);
        assert_eq!(got, Err(StartError::NoAnswer { wrong_app: false }));
        assert!(started.elapsed() < Duration::from_secs(3));
    }

    #[test]
    fn a_server_that_never_answers_cannot_hold_the_app_past_the_deadline() {
        let calls = Arc::new(AtomicUsize::new(0));
        let seen = calls.clone();
        let port = fake_server(move |_| { seen.fetch_add(1, Ordering::SeqCst); None });
        let started = Instant::now();
        let got = wait_for_health(port, Instant::now() + Duration::from_millis(1500), || None);
        assert_eq!(got, Err(StartError::NoAnswer { wrong_app: false }));
        assert!(started.elapsed() < Duration::from_secs(4), "took {:?}", started.elapsed());
        assert!(calls.load(Ordering::SeqCst) >= 1);
    }

    #[test]
    fn a_server_that_stops_while_starting_is_reported() {
        let port = { let l = TcpListener::bind("127.0.0.1:0").unwrap(); l.local_addr().unwrap().port() };
        let got = wait_for_health(port, Instant::now() + Duration::from_secs(10), || Some(Some(1)));
        assert_eq!(got, Err(StartError::Exited(Some(1))));
    }

    #[test]
    fn every_reason_is_a_sentence() {
        for err in [StartError::Missing(PathBuf::from("x")), StartError::Spawn("e".into()), StartError::Exited(Some(2)),
                    StartError::Exited(None), StartError::NoPortFile, StartError::NoAnswer { wrong_app: false },
                    StartError::NoAnswer { wrong_app: true }, StartError::Closing] {
            let text = err.reason();
            assert!(text.ends_with('.') && text.chars().next().unwrap().is_uppercase(), "{text}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_server_that_ignores_the_request_is_ended_with_its_children() {
        // cmd starts ping as a child of its own, like the packaged server's two processes.
        let child = Command::new("cmd").args(["/c", "ping -n 30 127.0.0.1 >nul"]).spawn().unwrap();
        let pid = child.id();
        let started = Instant::now();
        assert!(!stop_child(child, None, None, STOP_GRACE));
        assert!(started.elapsed() < Duration::from_secs(4), "with no port there is nothing to wait for");
        let out = Command::new("tasklist").args(["/FI", &format!("PID eq {pid}"), "/NH"]).output().unwrap();
        assert!(!String::from_utf8_lossy(&out.stdout).contains(&pid.to_string()), "process {pid} is still running");
    }

    #[test]
    fn a_missing_server_program_is_reported() {
        let server = Server::default();
        let got = server.start(Path::new(r"Z:\nowhere\lifestats-server.exe"), &Options::default());
        assert_eq!(got, Err(StartError::Missing(PathBuf::from(r"Z:\nowhere\lifestats-server.exe"))));
    }
}
