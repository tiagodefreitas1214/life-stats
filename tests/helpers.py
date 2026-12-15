"""What the Python tests share: a fresh copy of a module, temporary folders that are deleted when the test ends, a real
server process on one of them, and requests to it. Never your data: every folder here is a new temporary one.

The tests import it as `helpers`: `py -m unittest discover tests` puts tests/ on the path, as does running one file."""
import importlib.util
import json
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER = ROOT / "lifestats.py"
# The real interpreter, not a venv's python.exe: on Windows that one is a small launcher that starts the real
# interpreter as a child process, so the server's pid would not be the pid of the process we started.
PYTHON = getattr(sys, "_base_executable", None) or sys.executable

# A database from before events (version 1): an old log that migrate_db and the import bring up to date.
V1_SCHEMA = """
CREATE TABLE entries (day TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE achievements (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, text TEXT NOT NULL,
                           created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX achievements_day ON achievements(day);
CREATE TABLE skipped_data (day TEXT NOT NULL, metric TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (day, metric));
PRAGMA user_version = 1;
"""


def load(path):
    """A Python file as a new module: each test file that loads lifestats.py gets its own copy of its globals."""
    spec = importlib.util.spec_from_file_location(Path(path).stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def temp_dir(test):
    """A new empty folder, deleted when `test` ends, whether it passes or fails."""
    folder = Path(tempfile.mkdtemp(prefix="life-stats-py-test-"))
    test.addCleanup(shutil.rmtree, folder, ignore_errors=True)
    return folder


class closing_db:
    """sqlite3's own context manager commits but never closes; Windows can't delete an open file."""

    def __init__(self, path):
        self.conn = sqlite3.connect(path)

    def __enter__(self):
        return self.conn

    def __exit__(self, *exc):
        self.conn.commit()
        self.conn.close()


def start_server(test, data, *extra):
    """Start lifestats.py on the folder `data` as the desktop app does: a port the system picks, written to a port file
    in a folder that doesn't exist yet, next to `data`. Waits for that file; returns (process, port file, its contents).
    The process is stopped when `test` ends, before its folder is deleted."""
    port_file = Path(data).parent / "run" / "server.json"
    proc = subprocess.Popen([PYTHON, str(SERVER), "--data", str(data), "--port", "0", "--port-file", str(port_file),
                             "--no-browser", *extra], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    test.addCleanup(end, proc)
    deadline = time.monotonic() + 20
    while not port_file.exists():
        if proc.poll() is not None:
            test.fail("the server stopped before it was listening:\n" + proc.stdout.read())
        if time.monotonic() > deadline:
            test.fail("no port file after 20 s")
        time.sleep(0.05)
    return proc, port_file, json.loads(port_file.read_text(encoding="utf-8"))


def end(proc):
    """Stop the process if it still runs and close its output, so nothing holds its folder open."""
    if proc.poll() is None:
        proc.kill()
    proc.wait()
    proc.stdout.close()


def call(port, path, method="GET", body=None, host=None):
    """One request to the server on 127.0.0.1, `body` sent as JSON; returns (status, parsed JSON or raw bytes)."""
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if host:
        req.add_header("Host", host)
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            status, raw, ctype = res.status, res.read(), res.headers.get("Content-Type", "")
    except urllib.error.HTTPError as err:
        status, raw, ctype = err.code, err.read(), err.headers.get("Content-Type", "")
    return status, json.loads(raw) if "json" in ctype else raw
