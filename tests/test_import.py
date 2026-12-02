"""Import from a folder (POST /api/import), on throwaway folders only: never your data.

Zero loss: after an import the data folder in use holds the same days, values, events and skipped values as the
folder it came from, that folder is byte for byte unchanged, and what was there before is kept in a backup.
Run with:  py -m unittest discover tests
"""
import hashlib
import importlib.util
import json
import shutil
import sqlite3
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
PYTHON = getattr(sys, "_base_executable", None) or sys.executable  # see test_embeddable

spec = importlib.util.spec_from_file_location("lifestats_for_import_tests", SERVER)
ls = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ls)

EXAMPLE = json.loads((ROOT / "config.example.json").read_text(encoding="utf-8"))
V1_SCHEMA = """
CREATE TABLE entries (day TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE achievements (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, text TEXT NOT NULL,
                           created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE skipped_data (day TEXT NOT NULL, metric TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (day, metric));
PRAGMA user_version = 1;
"""


def temp_folder(name):
    folder = Path(tempfile.mkdtemp(prefix="life-stats-import-")) / name
    folder.mkdir()
    return folder


def write_config(folder, config=None):
    (folder / "config.json").write_text(json.dumps(config or EXAMPLE, indent=2) + "\n", encoding="utf-8")


def make_source(v1=False):
    """A fake Life Stats data folder (like an old data/), made with plain SQLite and then left alone."""
    src = temp_folder("data")
    write_config(src, {**EXAMPLE, "startDate": "2026-10-19"})
    (src / "settings.json").write_text('{"accent": "teal", "style": "graphite"}\n', encoding="utf-8")
    with closing_db(src / "tracker.db") as c:
        if v1:
            c.executescript(V1_SCHEMA)
            c.execute("INSERT INTO achievements (day, text, created_at, updated_at) VALUES ('2026-10-20', 'Moved', 'c', 'u')")
        else:
            c.executescript(ls.SCHEMA)
            c.execute(f"PRAGMA user_version = {ls.DATA_VERSION}")
            c.executemany("INSERT INTO events (day, title, text, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                          [("2026-10-20", "New job", "First day — ü", '["work"]', "2026-10-20T20:00:00", "2026-10-20T20:00:00"),
                           ("2026-11-02", "", "A trip", '["travel"]', "2026-11-02T21:00:00", "2026-11-03T08:00:00")])
        c.executemany("INSERT INTO entries VALUES (?, ?, ?, ?)",
                      [("2026-10-19", '{"sleep": 7.5, "mood": 3}', "2026-10-19T22:00:00", "2026-10-19T22:00:00"),
                       ("2026-10-20", '{"sleep": 6, "mood": 0.75}', "2026-10-20T22:00:00", "2026-10-21T09:00:00"),
                       ("2026-10-22", '{"sleep": null}', "2026-10-22T22:00:00", "2026-10-22T22:00:00")])
        c.execute("INSERT INTO skipped_data VALUES ('2026-10-21', 'sleep', '2026-10-22T08:00:00')")
    (src / "backups").mkdir()
    shutil.copy2(src / "tracker.db", src / "backups" / "pre-migration-v1.db")
    (src / "backups" / "config-before-phase1-2026-12-02-101500.json").write_text("{}", encoding="utf-8")
    return src


class closing_db:
    """sqlite3's own context manager commits but never closes; Windows can't delete an open file."""

    def __init__(self, path):
        self.conn = sqlite3.connect(path)

    def __enter__(self):
        return self.conn

    def __exit__(self, *exc):
        self.conn.commit()
        self.conn.close()


def make_target():
    """The app's data folder as a first start leaves it: the example config and an empty database."""
    target = temp_folder("LifeStats")
    ls.use_location(target, 8799)
    write_config(target)
    ls.init_db()
    return target


def snapshot(folder):
    """Every file under folder with the hash of its bytes."""
    return {p.relative_to(folder).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(folder.rglob("*")) if p.is_file()}


def rows(db, sql):
    with closing_db(db) as c:
        return c.execute(sql).fetchall()


def saved_copies(target):
    return sorted(target.parent.glob(f"{target.name}-before-import-*"))


class Import(unittest.TestCase):
    def test_everything_arrives_and_the_counts_match(self):
        src, target = make_source(), make_target()
        result = ls.import_folder(str(src))
        self.assertEqual(result["source"], {"days": 3, "events": 2, "skipped": 1})
        self.assertEqual(result["target"], result["source"])
        self.assertTrue(result["match"])
        for sql in ("SELECT * FROM entries ORDER BY day", "SELECT * FROM events ORDER BY id",
                    "SELECT * FROM skipped_data ORDER BY day, metric"):
            self.assertEqual(rows(target / "tracker.db", sql), rows(src / "tracker.db", sql), sql)
        self.assertEqual((target / "config.json").read_bytes(), (src / "config.json").read_bytes())
        self.assertEqual((target / "settings.json").read_bytes(), (src / "settings.json").read_bytes())
        self.assertEqual(result["backupsCopied"], 2)
        for name in ("pre-migration-v1.db", "config-before-phase1-2026-12-02-101500.json"):
            self.assertEqual((target / "backups" / name).read_bytes(), (src / "backups" / name).read_bytes())

    def test_the_source_folder_is_byte_for_byte_unchanged(self):
        src, _ = make_source(), make_target()
        before = snapshot(src)
        ls.import_folder(str(src))
        self.assertEqual(snapshot(src), before, "no file in the source may change, appear or go")

    def test_the_folder_in_use_is_backed_up_first(self):
        src, target = make_source(), make_target()
        config_before = (target / "config.json").read_bytes()
        result = ls.import_folder(str(src))
        copies = saved_copies(target)
        # Resolved: a temp folder can have a short 8.3 name (C:\Users\RUNNER~1\…) while the server reports the long one.
        self.assertEqual([p.resolve() for p in copies], [Path(result["backup"]).resolve()])
        self.assertEqual((copies[0] / "config.json").read_bytes(), config_before)
        self.assertEqual(rows(copies[0] / "tracker.db", "SELECT count(*) FROM entries"), [(0,)])

    def test_check_only_says_what_would_happen(self):
        src, target = make_source(), make_target()
        before = snapshot(target)
        result = ls.import_folder(str(src), check=True)
        self.assertEqual(result["source"], {"days": 3, "events": 2, "skipped": 1})
        self.assertEqual(result["target"], {"days": 0, "events": 0, "skipped": 0})
        self.assertFalse(result["targetHasData"])
        self.assertEqual(snapshot(target), before)
        self.assertEqual(saved_copies(target), [])

    def test_a_log_in_use_is_only_replaced_when_confirmed(self):
        src, target = make_source(), make_target()
        with closing_db(target / "tracker.db") as c:
            c.execute("INSERT INTO entries VALUES ('2026-12-02', '{\"sleep\": 8}', 'c', 'u')")
        before = snapshot(target)
        with self.assertRaises(ls.ImportConflict) as caught:
            ls.import_folder(str(src))
        self.assertIn("1 days", str(caught.exception))
        self.assertEqual(caught.exception.details["target"], {"days": 1, "events": 0, "skipped": 0})
        self.assertEqual(snapshot(target), before, "nothing changes without the confirmation")
        self.assertEqual(saved_copies(target), [])

        result = ls.import_folder(str(src), overwrite=True)
        self.assertTrue(result["match"])
        copy = saved_copies(target)[0]
        self.assertEqual(rows(copy / "tracker.db", "SELECT day FROM entries"), [("2026-12-02",)], "the replaced day is kept")

    def test_backups_can_be_left_behind(self):
        src, target = make_source(), make_target()
        result = ls.import_folder(str(src), backups=False)
        self.assertEqual(result["backupsCopied"], 0)
        self.assertFalse((target / "backups" / "pre-migration-v1.db").exists())

    def test_an_older_log_is_brought_up_to_date_after_the_copy(self):
        src, target = make_source(v1=True), make_target()
        before = snapshot(src)
        result = ls.import_folder(str(src))
        self.assertEqual(result["source"], {"days": 3, "events": 1, "skipped": 1})
        self.assertTrue(result["match"])
        self.assertEqual(rows(target / "tracker.db", "PRAGMA user_version"), [(ls.DATA_VERSION,)])
        self.assertEqual(rows(target / "tracker.db", "SELECT day, text FROM events"), [("2026-10-20", "Moved")])
        self.assertEqual(snapshot(src), before, "the source keeps its old format")


class Refused(unittest.TestCase):
    def setUp(self):
        self.target = make_target()
        self.before = snapshot(self.target)

    def tearDown(self):
        self.assertEqual(snapshot(self.target), self.before, "a refused import changes nothing")
        self.assertEqual(saved_copies(self.target), [])

    def refused(self, folder, words):
        with self.assertRaises(ValueError) as caught:
            ls.import_folder(folder)
        self.assertIn(words, str(caught.exception))

    def test_a_folder_that_isnt_life_stats(self):
        self.refused(str(temp_folder("empty")), "isn't a Life Stats data folder")
        only_config = temp_folder("config-only")
        write_config(only_config)
        self.refused(str(only_config), "no tracker.db")

    def test_a_tracker_db_that_isnt_a_database(self):
        src = make_source()
        (src / "tracker.db").write_bytes(b"this is not sqlite" * 100)
        self.refused(str(src), "isn't a database")

    def test_a_database_without_a_log(self):
        src = make_source()
        (src / "tracker.db").unlink()
        with closing_db(src / "tracker.db") as c:
            c.execute("CREATE TABLE other (x)")
        self.refused(str(src), "holds no Life Stats log")

    def test_a_config_that_cant_be_read(self):
        src = make_source()
        (src / "config.json").write_text("{ not json", encoding="utf-8")
        self.refused(str(src), "can't be read")
        (src / "config.json").write_text('{"categories": []}', encoding="utf-8")
        self.refused(str(src), "no list of metrics")

    def test_a_log_from_a_newer_life_stats(self):
        src = make_source()
        with closing_db(src / "tracker.db") as c:
            c.execute("PRAGMA user_version = 99")
        self.refused(str(src), "newer Life Stats")

    def test_paths_that_dont_lead_to_a_folder(self):
        self.refused(str(self.target.parent / "missing"), "there is no folder")
        self.refused("data", "whole path")
        self.refused("", "choose the folder")
        with self.assertRaises(ValueError):
            ls.import_folder(None)

    def test_the_folder_in_use_itself(self):
        self.refused(str(self.target), "using now")


class OverHttp(unittest.TestCase):
    """One round trip through a real server process, as the desktop app makes it."""

    def call(self, body):
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}/api/import", data=json.dumps(body).encode(),
                                     method="POST", headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=10) as res:
                return res.status, json.loads(res.read())
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read())

    def test_check_import_and_conflict(self):
        src, target = make_source(), temp_folder("LifeStats")
        write_config(target)
        port_file = target.parent / "server.json"
        proc = subprocess.Popen([PYTHON, str(SERVER), "--data", str(target), "--port", "0", "--port-file", str(port_file),
                                 "--no-browser"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.addCleanup(lambda: proc.poll() is None and proc.kill())
        deadline = time.monotonic() + 20
        while not port_file.exists():
            self.assertIsNone(proc.poll(), "the server stopped")
            self.assertLess(time.monotonic(), deadline, "no port file after 20 s")
            time.sleep(0.05)
        self.port = json.loads(port_file.read_text(encoding="utf-8"))["port"]

        status, body = self.call({"from": str(src), "check": True})
        self.assertEqual((status, body["source"], body["targetHasData"]), (200, {"days": 3, "events": 2, "skipped": 1}, False))
        status, body = self.call({"from": str(src)})
        self.assertEqual((status, body["match"]), (200, True))
        status, body = self.call({"from": str(src)})
        self.assertEqual(status, 409, "the second time, the log in use holds data")
        self.assertEqual(body["target"], {"days": 3, "events": 2, "skipped": 1})
        status, body = self.call({"from": "relative\\path"})
        self.assertEqual(status, 400)
        self.assertIn("whole path", body["error"])
        proc.kill()
        proc.wait()


if __name__ == "__main__":
    unittest.main()
