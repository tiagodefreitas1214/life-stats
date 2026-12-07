"""The server as the desktop app runs it: packaged defaults, a free port, a port file, and a clean stop.

Each server test starts a real server process on a temporary data folder, on a port the system picks
(never 8765, so your own Life Stats can keep running).  Run with:  py -m unittest discover tests
"""
import importlib.util
import json
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER = ROOT / "lifestats.py"
# The real interpreter, not a venv's python.exe: on Windows that one is a small launcher that starts the real
# interpreter as a child process, so the server's pid would not be the pid of the process we started.
PYTHON = getattr(sys, "_base_executable", None) or sys.executable

spec = importlib.util.spec_from_file_location("lifestats_for_embeddable_tests", SERVER)
ls = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ls)
DATA_DIR_AT_IMPORT = ls.DATA_DIR  # this module never calls use_location, so this is the untouched default


def call(port, path, method="GET", body=None, host=None):
    """One request to the server; returns (status, parsed JSON or raw bytes)."""
    headers = {"Content-Type": "application/json"} if body is not None else {}
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=body, method=method, headers=headers)
    if host:
        req.add_header("Host", host)
    try:
        with urllib.request.urlopen(req, timeout=5) as res:
            status, raw, ctype = res.status, res.read(), res.headers.get("Content-Type", "")
    except urllib.error.HTTPError as err:
        status, raw, ctype = err.code, err.read(), err.headers.get("Content-Type", "")
    return status, json.loads(raw) if "json" in ctype else raw


class ServerProcess(unittest.TestCase):
    def start(self, *extra):
        """Start a server like the desktop app does and wait for its port file. Returns (process, port file, info)."""
        tmp = Path(tempfile.mkdtemp())
        port_file = tmp / "run" / "server.json"  # in a folder that doesn't exist yet
        proc = subprocess.Popen([PYTHON, str(SERVER), "--data", str(tmp / "data"), "--port", "0",
                                 "--port-file", str(port_file), "--no-browser", *extra],
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.addCleanup(lambda: proc.poll() is None and proc.kill())
        deadline = time.monotonic() + 20
        while not port_file.exists():
            if proc.poll() is not None:
                self.fail("the server stopped before it was listening:\n" + proc.stdout.read())
            if time.monotonic() > deadline:
                proc.kill()
                self.fail("no port file after 20 s")
            time.sleep(0.05)
        info = json.loads(port_file.read_text(encoding="utf-8"))
        self.data = tmp / "data"
        return proc, port_file, info

    def stopped(self, proc, timeout=10):
        """Wait for the process to end; returns its exit code and everything it printed."""
        try:
            out, _ = proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            proc.kill()
            self.fail(f"the server was still running after {timeout} s")
        return proc.returncode, out

    def test_a_free_port_is_picked_reported_and_accepted(self):
        proc, port_file, info = self.start()
        port = info["port"]
        self.assertIsInstance(port, int)
        self.assertGreater(port, 0)
        self.assertEqual(info["pid"], proc.pid)
        self.assertEqual(call(port, "/api/health"), (200, {"app": "life-stats", "ok": True}))
        status, page = call(port, "/")
        built = (ROOT / "web" / "dist" / "index.html").exists()  # the Python tests don't need Node to have built it
        self.assertEqual(status, 200 if built else 503)
        self.assertIn(b"<html", page)
        self.assertEqual(call(port, "/api/health", host=f"localhost:{port}")[0], 200)
        self.assertEqual(call(port, "/api/health", host="localhost:8765" if port != 8765 else "localhost:1")[0], 403)
        self.assertTrue((self.data / "config.json").is_file())  # a new data folder is set up as usual
        self.assertTrue((self.data / "tracker.db").is_file())

        self.assertEqual(call(port, "/api/shutdown", "POST", b"{}"), (200, {"stopping": True}))
        code, out = self.stopped(proc)
        self.assertEqual(code, 0, out)
        self.assertIn("Stopped.", out)
        self.assertFalse(port_file.exists(), "the port file must go when the server stops")

    def test_the_server_stops_when_the_app_that_started_it_ends(self):
        app = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(120)"])
        self.addCleanup(lambda: app.poll() is None and app.kill())
        proc, port_file, info = self.start("--parent-pid", str(app.pid))
        self.assertEqual(call(info["port"], "/api/health")[0], 200)
        time.sleep(0.5)
        self.assertIsNone(proc.poll(), "the server must keep running while the app runs")
        app.kill()  # like the app crashing: it can't ask the server to stop
        app.wait()
        code, out = self.stopped(proc)
        self.assertEqual(code, 0, out)
        self.assertIn("has closed", out)
        self.assertFalse(port_file.exists())


class PackagedDefaults(unittest.TestCase):
    def test_run_from_source_the_data_stays_in_data(self):
        self.assertEqual(ls.default_data_dir(frozen=False), ROOT / "data")
        self.assertEqual(DATA_DIR_AT_IMPORT, (ROOT / "data").resolve())
        self.assertIsNone(ls.parse_args([]).data)  # so main() uses default_data_dir()

    def test_packaged_the_data_goes_to_appdata(self):
        appdata = Path(tempfile.gettempdir()) / "Roaming"
        self.assertEqual(ls.default_data_dir(frozen=True, environ={"APPDATA": str(appdata)}), appdata / "LifeStats")
        self.assertEqual(ls.default_data_dir(frozen=True, environ={}), Path.home() / "AppData" / "Roaming" / "LifeStats")

    def test_packaged_no_browser_is_opened(self):
        self.assertTrue(ls.wants_browser(ls.parse_args([]), frozen=False))
        self.assertFalse(ls.wants_browser(ls.parse_args([]), frozen=True))
        self.assertFalse(ls.wants_browser(ls.parse_args(["--no-browser"]), frozen=False))

    def test_port_zero_is_kept(self):
        self.assertEqual(ls.chosen_port(ls.parse_args(["--port", "0"]), ls.DEFAULT_PORT), 0)
        self.assertEqual(ls.chosen_port(ls.parse_args([]), ls.DEFAULT_PORT), 8765)
        self.assertEqual(ls.chosen_port(ls.parse_args(["--demo"]), ls.DEMO_PORT), 8766)

    def test_resources_come_from_the_source_folder_when_not_packaged(self):
        self.assertFalse(ls.FROZEN)
        self.assertEqual(ls.STATIC_DIR, ROOT / "web" / "dist")
        self.assertTrue(ls.EXAMPLE_CONFIG.is_file())


if __name__ == "__main__":
    unittest.main()
