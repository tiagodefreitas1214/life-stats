"""Server tests on throwaway databases (never your data).  Run with:  py -m unittest discover tests"""
import http.client
import importlib.util
import json
import shutil
import sqlite3
import sys
import tempfile
import threading
import unittest
from datetime import date, timedelta
from pathlib import Path

spec = importlib.util.spec_from_file_location("lifestats", Path(__file__).resolve().parent.parent / "lifestats.py")
ls = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ls)

OLD_SCHEMA = """
CREATE TABLE entries (day TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE achievements (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, text TEXT NOT NULL,
                           created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX achievements_day ON achievements(day);
CREATE TABLE skipped_data (day TEXT NOT NULL, metric TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (day, metric));
PRAGMA user_version = 1;
"""


def fresh_dir():
    tmp = Path(tempfile.mkdtemp())
    ls.use_location(tmp, 8799)
    return tmp


class Migrations(unittest.TestCase):
    def old_database(self, events):
        tmp = fresh_dir()
        with sqlite3.connect(ls.DB_PATH) as c:
            c.executescript(OLD_SCHEMA)
            c.execute("INSERT INTO entries VALUES ('2026-11-01', '{\"gym\": true}', 'c', 'u')")
            c.executemany("INSERT INTO achievements (day, text, created_at, updated_at) VALUES (?, ?, ?, ?)", events)
        return tmp

    def test_achievements_become_events_unchanged(self):
        events = [("2026-11-03", "Started the new job", "2026-11-03T20:00:00", "2026-11-03T20:00:00"),
                  ("2026-11-10", "Line one\nline two — ü", "2026-11-10T21:00:00", "2026-11-11T08:00:00")]
        tmp = self.old_database(events)
        ls.init_db()
        with sqlite3.connect(ls.DB_PATH) as c:
            c.row_factory = sqlite3.Row
            self.assertEqual(c.execute("PRAGMA user_version").fetchone()[0], 2)
            names = {r[0] for r in c.execute("SELECT name FROM sqlite_master")}
            self.assertIn("events", names)
            self.assertNotIn("achievements", names)
            rows = [ls.event_dict(r) for r in c.execute("SELECT * FROM events ORDER BY id")]
        self.assertEqual([(r["day"], r["text"], r["createdAt"], r["updatedAt"]) for r in rows], events)
        self.assertEqual([(r["id"], r["title"], r["tags"]) for r in rows], [(1, "", []), (2, "", [])])
        backups = list((tmp / "backups").glob("pre-migration-v2-*.db"))
        self.assertEqual(len(backups), 1)
        with sqlite3.connect(backups[0]) as c:  # the backup is the database exactly as it was
            self.assertEqual(c.execute("SELECT day, text, created_at, updated_at FROM achievements ORDER BY id").fetchall(), events)
        ls.init_db()  # a second start changes nothing and takes no second backup
        self.assertEqual(len(list((tmp / "backups").glob("pre-migration-v2-*.db"))), 1)
        with sqlite3.connect(ls.DB_PATH) as c:
            self.assertEqual(c.execute("SELECT count(*) FROM events").fetchone()[0], 2)
            self.assertEqual(c.execute("SELECT data FROM entries").fetchone()[0], '{"gym": true}')

    def test_new_database_starts_at_the_current_version(self):
        fresh_dir()
        ls.init_db()
        with sqlite3.connect(ls.DB_PATH) as c:
            self.assertEqual(c.execute("PRAGMA user_version").fetchone()[0], ls.DATA_VERSION)
            cols = [r[1] for r in c.execute("PRAGMA table_info(events)")]
        self.assertEqual(cols, ["id", "day", "title", "text", "tags", "created_at", "updated_at"])

    def test_a_database_from_before_version_1_is_left_alone(self):
        fresh_dir()
        with sqlite3.connect(ls.DB_PATH) as c:
            c.executescript(OLD_SCHEMA.replace("PRAGMA user_version = 1;", ""))
            c.execute("INSERT INTO entries VALUES ('2026-10-20', '{\"coffee\": true}', 'c', 'u')")
        ls.init_db()
        with sqlite3.connect(ls.DB_PATH) as c:
            self.assertEqual(c.execute("PRAGMA user_version").fetchone()[0], 0)
            self.assertEqual(c.execute("SELECT data FROM entries").fetchone()[0], '{"coffee": true}')


class RenameKeys(unittest.TestCase):
    """A metric's "renamedFrom" moves its stored values to the new key once, after a backup, never overwriting."""
    METRICS = [{"key": "exercise", "renamedFrom": ["gym"]}, {"key": "reading", "renamedFrom": ["books"]}, {"key": "sleep"}]

    def database(self, rows, skips=()):
        tmp = fresh_dir()
        ls.init_db()
        with sqlite3.connect(ls.DB_PATH) as c:
            c.executemany("INSERT INTO entries VALUES (?, ?, 'c', 'u')", [(d, json.dumps(v)) for d, v in rows])
            c.executemany("INSERT INTO skipped_data VALUES (?, ?, 'c')", skips)
        return tmp

    def state(self):
        with sqlite3.connect(ls.DB_PATH) as c:
            return ([(d, json.loads(v)) for d, v in c.execute("SELECT day, data FROM entries ORDER BY day")],
                    c.execute("SELECT day, metric FROM skipped_data ORDER BY day, metric").fetchall())

    @staticmethod
    def backups(tmp):
        return sorted((tmp / "backups").glob("pre-rename-*.db"))

    def test_renames_in_place_and_backs_up_once(self):
        tmp = self.database([("2026-11-01", {"sleep": 7, "gym": True, "books": False, "stress": 3.25}), ("2026-11-02", {"sleep": 8})],
                            [("2026-11-01", "gym"), ("2026-11-02", "sleep")])
        ls.rename_keys(self.METRICS)
        entries, skips = self.state()
        self.assertEqual(list(entries[0][1].items()), [("sleep", 7), ("exercise", True), ("reading", False), ("stress", 3.25)])
        self.assertEqual(entries[1][1], {"sleep": 8})
        self.assertEqual(skips, [("2026-11-01", "exercise"), ("2026-11-02", "sleep")])
        self.assertEqual(len(self.backups(tmp)), 1)
        with sqlite3.connect(self.backups(tmp)[0]) as c:  # the backup holds the old keys
            self.assertIn('"gym": true', c.execute("SELECT data FROM entries WHERE day = '2026-11-01'").fetchone()[0])
        before = self.state()
        ls.rename_keys(self.METRICS)  # a second start changes nothing
        self.assertEqual(self.state(), before)
        self.assertEqual(len(self.backups(tmp)), 1)

    def test_a_day_with_both_keys_blocks_everything(self):
        tmp = self.database([("2026-11-01", {"gym": True}), ("2026-11-02", {"gym": True, "exercise": False})])
        before = self.state()
        ls.rename_keys(self.METRICS)
        self.assertEqual(self.state(), before)
        self.assertEqual(self.backups(tmp), [])

    def test_a_skip_under_both_keys_blocks_everything(self):
        tmp = self.database([("2026-11-01", {"gym": True})], [("2026-11-03", "gym"), ("2026-11-03", "exercise")])
        before = self.state()
        ls.rename_keys(self.METRICS)
        self.assertEqual(self.state(), before)
        self.assertEqual(self.backups(tmp), [])

    def test_nothing_to_rename(self):
        tmp = self.database([("2026-11-01", {"gym": True})])
        ls.rename_keys([{"key": "sleep"}])
        self.assertEqual(self.state()[0], [("2026-11-01", {"gym": True})])
        self.assertEqual(self.backups(tmp), [])


class ConvertLevels(unittest.TestCase):
    """A yes/no metric that became a "level" has its stored yes/no values converted once, after a backup."""
    METRICS = [{"key": "alcohol", "type": "level", "levels": ["None", "Low", "Moderate", "High"], "fromYes": 2}, {"key": "gym", "type": "bool"}]

    def test_yes_becomes_from_yes_and_no_becomes_none(self):
        tmp = fresh_dir()
        ls.init_db()
        rows = [("2026-11-01", {"alcohol": True, "gym": True}), ("2026-11-02", {"alcohol": False, "gym": False}),
                ("2026-11-03", {"alcohol": None}), ("2026-11-04", {"alcohol": 3})]
        with sqlite3.connect(ls.DB_PATH) as c:
            c.executemany("INSERT INTO entries VALUES (?, ?, 'c', 'u')", [(d, json.dumps(v)) for d, v in rows])
        ls.convert_levels(self.METRICS)
        with sqlite3.connect(ls.DB_PATH) as c:
            got = [(d, json.loads(v)) for d, v in c.execute("SELECT day, data FROM entries ORDER BY day")]
        self.assertEqual(got, [("2026-11-01", {"alcohol": 2, "gym": True}), ("2026-11-02", {"alcohol": 0, "gym": False}),
                               ("2026-11-03", {"alcohol": None}), ("2026-11-04", {"alcohol": 3})])
        backups = list((tmp / "backups").glob("pre-levels-*.db"))
        self.assertEqual(len(backups), 1)
        ls.convert_levels(self.METRICS)  # a second start changes nothing and takes no second backup
        self.assertEqual(len(list((tmp / "backups").glob("pre-levels-*.db"))), 1)

    def test_levels_are_validated(self):
        metrics = self.METRICS
        self.assertEqual(ls.clean_values({"alcohol": 3, "gym": True}, metrics, {})["alcohol"], 3)
        self.assertEqual(ls.clean_values({"alcohol": None, "gym": None}, metrics, {})["alcohol"], None)
        for bad in (4, -1, 1.5, True, "2"):
            with self.assertRaises(ValueError, msg=bad):
                ls.clean_values({"alcohol": bad, "gym": True}, metrics, {})


class Backups(unittest.TestCase):
    def test_only_dated_daily_copies_are_pruned(self):
        """A one-time backup such as config-before-phase1-….json is never deleted and never takes a daily copy's place."""
        tmp = fresh_dir()
        ls.init_db()
        (tmp / "config.json").write_text('{"metrics": []}', encoding="utf-8")
        ls.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        start = date.today() - timedelta(days=40)
        for i in range(35):
            day = (start + timedelta(days=i)).isoformat()
            (ls.BACKUP_DIR / f"tracker-{day}.db").write_bytes(b"")
            (ls.BACKUP_DIR / f"config-{day}.json").write_text("{}", encoding="utf-8")
        one_time = ["config-before-phase1-2026-12-01-213005.json", "pre-rename-2026-11-01-100000.db"]
        for name in one_time:
            (ls.BACKUP_DIR / name).write_text("keep", encoding="utf-8")
        ls.backup_db()
        names = {p.name for p in ls.BACKUP_DIR.iterdir()}
        for name in one_time:
            self.assertIn(name, names)
        daily_configs = sorted(n for n in names if n.startswith("config-") and n[7:8].isdigit())
        daily_dbs = sorted(n for n in names if n.startswith("tracker-"))
        self.assertEqual((len(daily_configs), len(daily_dbs)), (ls.KEEP_BACKUPS, ls.KEEP_BACKUPS))
        self.assertEqual(daily_configs[-1], f"config-{date.today().isoformat()}.json")  # today's is among them


class ExampleConfig(unittest.TestCase):
    """config.example.json is what every new log starts from, and what the demo uses."""

    def setUp(self):
        self.config = json.loads(ls.EXAMPLE_CONFIG.read_text(encoding="utf-8"))
        self.metrics = self.config["metrics"]

    def test_a_new_data_folder_starts_from_it(self):
        """Even with a config.json next to lifestats.py, where the config lived before data/ (no longer read)."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copy(ls.ROOT / "lifestats.py", root)
            shutil.copy(ls.EXAMPLE_CONFIG, root)
            made_up = {"metrics": [{"key": "old", "label": "Old", "type": "number", "stat": "sum"}]}
            (root / "config.json").write_text(json.dumps(made_up), encoding="utf-8")
            copy_spec = importlib.util.spec_from_file_location("lifestats_copy", root / "lifestats.py")
            copy = importlib.util.module_from_spec(copy_spec)
            copy_spec.loader.exec_module(copy)
            copy.use_location(root / "data", 8799)
            copy.ensure_config()
            made = json.loads((root / "data" / "config.json").read_text(encoding="utf-8"))
        self.assertEqual(made["metrics"], self.metrics)
        self.assertEqual(made["startDate"], date.today().isoformat())

    def test_every_metric_is_valid(self):
        categories = [c["key"] for c in self.config["categories"]]
        keys = [m["key"] for m in self.metrics]
        self.assertEqual(len(keys), len(set(keys)), "metric keys must be unique")
        for m in self.metrics:
            with self.subTest(metric=m["key"]):
                self.assertTrue(m.get("label"))
                self.assertIn(m["category"], categories)
                self.assertIn(m["type"], ("bool", "number", "scale", "level"))
                self.assertIn(m["stat"], ("sum", "count", "countAtLeast", "avg"))
                if m["type"] in ("number", "scale"):
                    self.assertLess(m.get("min", 0), m["max"])
                if m["type"] == "scale" and m.get("step"):
                    steps = (m["max"] - m["min"]) / m["step"]
                    self.assertAlmostEqual(steps, round(steps), msg="the step must fit between min and max")
                if m["type"] == "level":
                    self.assertGreaterEqual(len(m["levels"]), 2)
                    self.assertTrue(all(isinstance(n, str) and n for n in m["levels"]))
        blank = ls.clean_values({k: None for k in keys}, self.metrics, {})  # a saved day with nothing filled in
        self.assertEqual({k: v for k, v in blank.items() if v is not None},
                         {m["key"]: m["emptyValue"] for m in self.metrics if "emptyValue" in m})
        for m in self.metrics:  # every emptyValue is itself a valid value
            if "emptyValue" in m:
                ls.clean_values({**{k: None for k in keys}, m["key"]: m["emptyValue"]}, self.metrics, {})

    def test_mood_is_rated_from_0_to_10_with_anger_and_sadness(self):
        mood = {m["key"]: m for m in self.metrics if m["category"] == "mood"}
        self.assertEqual(list(mood), ["satisfaction", "happiness", "stress", "energy", "anger", "sadness"])
        for key in ("satisfaction", "happiness", "stress", "energy", "sadness"):
            self.assertEqual((mood[key]["type"], mood[key]["min"], mood[key]["max"]), ("scale", 0, 10), key)
        self.assertIn("0 = none at all", mood["stress"]["hint"])
        self.assertIn("0 = the worst possible day", mood["happiness"]["hint"])
        anger, sadness = mood["anger"], mood["sadness"]
        self.assertEqual((anger["type"], anger["levels"], anger["emptyValue"], anger["stat"], anger["required"]),
                         ("level", ["None", "Low", "Moderate", "High"], 0, "count", True))
        self.assertEqual((sadness["step"], sadness["stat"], sadness["required"]), (0.25, "avg", True))
        self.assertNotIn("emptyValue", sadness)
        self.assertNotIn("since", anger)  # a new config starts today, so the metric is there from the start

    def test_the_demo_only_makes_values_the_config_accepts(self):
        spec_demo = importlib.util.spec_from_file_location("demo", Path(__file__).resolve().parent.parent / "demo.py")
        demo = importlib.util.module_from_spec(spec_demo)
        spec_demo.loader.exec_module(demo)
        rnd = demo.random.Random(7)
        keys = {m["key"] for m in self.metrics}
        for ago in range(demo.DAYS, 0, -1):
            values = demo.day_values(rnd, date.today() - timedelta(days=ago), ago)
            self.assertEqual(set(values), keys)
            ls.clean_values(values, self.metrics, {})


def built_page():
    """A stand-in for the page Vite builds into web/dist/, so these tests need neither Node nor a build."""
    root = Path(tempfile.mkdtemp())
    (root / "assets").mkdir()
    (root / "index.html").write_text('<html lang="en">\n<link rel="icon" href="/icon.ico">\n<link rel="icon" href="/icon.svg">\n')
    (root / "assets" / "index-abc123.js").write_text("console.log(1)")
    (root / "icon.ico").write_bytes(b"\0\0\1\0")
    (root / "icon.svg").write_text("<svg/>")
    return root


class StaticFiles(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, ls, "STATIC_DIR", ls.STATIC_DIR)
        self.real = ls.STATIC_DIR = built_page()

    def test_files_are_found_when_the_folder_is_not_written_the_canonical_way(self):
        """The packaged server's static/ is in %TEMP%, which can be a short 8.3 path; a path with .. stands in for it."""
        ls.STATIC_DIR = self.real / "assets" / ".."
        self.assertEqual(ls.static_file("/"), (self.real / "index.html").resolve())
        self.assertEqual(ls.static_file("/assets/index-abc123.js"), (self.real / "assets" / "index-abc123.js").resolve())
        self.assertEqual(ls.static_file("/favicon.ico"), (self.real / "icon.ico").resolve())

    def test_an_unbuilt_page_explains_how_to_build_it(self):
        ls.STATIC_DIR = Path(tempfile.mkdtemp()) / "dist"  # a fresh clone: web/dist/ doesn't exist yet
        server = ls.ThreadingHTTPServer(("127.0.0.1", 0), ls.Handler)
        port = server.server_address[1]
        self.addCleanup(setattr, ls, "ALLOWED_HOSTS", ls.ALLOWED_HOSTS)
        ls.ALLOWED_HOSTS = {f"127.0.0.1:{port}"}
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)

        def get(path):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            try:
                conn.request("GET", path)
                res = conn.getresponse()
                return res.status, res.read()
            finally:
                conn.close()

        status, body = get("/")
        self.assertEqual(status, 503)
        self.assertIn(b"npm run build", body)
        self.assertEqual(get("/missing.js")[0], 404)  # anything else is a plain "not found"
        self.assertEqual(get("/api/health")[0], 200)  # the API works without the page

    def test_nothing_outside_static_is_served(self):
        for path in ("/../lifestats.py", "/js/../../config.example.json", "/missing.html", "/js"):
            self.assertIsNone(ls.static_file(path), path)

    @unittest.skipUnless(sys.platform == "win32", "8.3 short names exist on Windows only")
    def test_a_real_short_path_works(self):
        import ctypes
        buf = ctypes.create_unicode_buffer(1024)
        if not ctypes.windll.kernel32.GetShortPathNameW(str(self.real), buf, 1024) or buf.value == str(self.real):
            self.skipTest("this folder has no different short name")
        ls.STATIC_DIR = Path(buf.value)
        self.assertEqual(ls.static_file("/index.html"), (self.real / "index.html").resolve())


class Icons(unittest.TestCase):
    def test_icon_links_carry_the_file_date_so_a_new_logo_gets_a_new_address(self):
        fresh_dir()
        self.addCleanup(setattr, ls, "STATIC_DIR", ls.STATIC_DIR)
        ls.STATIC_DIR = built_page()
        page = ls.page_with_settings((ls.STATIC_DIR / "index.html").read_bytes())
        for name in ("icon.ico", "icon.svg"):
            stamp = int((ls.STATIC_DIR / name).stat().st_mtime)
            self.assertIn(f'href="/{name}?v={stamp}"'.encode(), page)


class Validation(unittest.TestCase):
    def test_events(self):
        today = date.today().isoformat()
        self.assertEqual(ls.clean_event({"day": today, "title": " Moved ", "tags": ["change", "change", "travel"]}),
                         (today, "Moved", "", ["change", "travel"]))
        self.assertEqual(ls.clean_event({"day": today, "text": "Only a description"})[2], "Only a description")
        future = (date.today() + timedelta(days=1)).isoformat()
        for bad in ({"day": future, "title": "x"}, {"day": today}, {"day": today, "title": "  "}, {"day": "2026-02-30", "title": "x"},
                    {"day": today, "title": "x" * 121}, {"day": today, "title": "x", "tags": "work"},
                    {"day": today, "title": "x", "tags": ["x" * 41]}, {"day": today, "title": "x", "tags": ["t"] * 13}):
            with self.assertRaises(ValueError, msg=bad):
                ls.clean_event(bad)

    def test_a_page_with_another_list_of_metrics_cannot_save(self):
        metrics = [{"key": "gym", "type": "bool"}, {"key": "sleep", "type": "number", "min": 0, "max": 14}]
        self.assertEqual(ls.clean_values({"gym": True, "sleep": 7.5}, metrics, {"old": 1}), {"old": 1, "gym": True, "sleep": 7.5})
        for stale in ({"gym": True}, {"gym": True, "sleep": 7, "oldkey": True}, {"oldkey": True, "sleep": 7}):
            with self.assertRaises(ValueError):
                ls.clean_values(stale, metrics, {})

    def test_settings(self):
        fresh_dir()
        defaults = {"style": "fieldnotes", "mode": "system", "lightPalette": "default", "darkPalette": "default",
                    "accent": "classic", "metricView": "cards", "language": "system", "weekStart": "monday",
                    "font": "default", "textSize": "normal"}
        self.assertEqual(ls.load_settings(), defaults)
        self.assertEqual(ls.save_settings({"style": "daylight"})["style"], "daylight")
        self.assertEqual(ls.save_settings({"darkPalette": "espresso", "accent": "teal"})["darkPalette"], "espresso")
        for bad in ({"style": "neon"}, {"font": "x"}, {}, ["style"], {"lightPalette": "midnight"}, {"accent": "#ff0000"},
                    {"language": "pt"}, {"weekStart": "saturday"}, {"textSize": "huge"}, {"zoom": "large"}):
            with self.assertRaises(ValueError):
                ls.save_settings(bad)
        ls.SETTINGS_PATH.write_text('{"style": "neon", "mode": "dark", "accent": "teal"}', encoding="utf-8")  # an edited file
        self.assertEqual(ls.load_settings(), {**defaults, "mode": "dark", "accent": "teal"})
        page = ls.page_with_settings(b'<!doctype html>\n<html lang="en">\n<head>')
        self.assertIn(b'<html lang="en" data-style="fieldnotes" data-mode-pref="dark" data-light-palette="default" '
                      b'data-dark-palette="default" data-accent="teal" data-metric-view="cards" data-language="system" '
                      b'data-week-start="monday" data-font="default" data-text-size="normal">', page)

    def test_the_reading_settings_are_on_the_page(self):
        """Week start, font and text size reach <html> as data-week-start, data-font and data-text-size."""
        fresh_dir()
        ls.save_settings({"weekStart": "sunday", "font": "newsreader", "textSize": "large"})
        page = ls.page_with_settings(b'<!doctype html>\n<html lang="en">\n<head>')
        self.assertIn(b'data-week-start="sunday" data-font="newsreader" data-text-size="large">', page)
        self.assertEqual(set(ls.SETTING_ATTRS), set(ls.SETTINGS))  # every setting has its attribute

    def test_the_language_setting_is_on_the_page_as_lang_and_data_language(self):
        """Spanish is lang="es" from the first frame; "system" starts as English and the page picks the browser's."""
        fresh_dir()
        page = lambda: ls.page_with_settings(b'<!doctype html>\n<html lang="en">\n<head>')
        self.assertIn(b'<html lang="en" ', page())
        self.assertIn(b'data-language="system" ', page())
        ls.save_settings({"language": "es"})
        self.assertIn(b'<html lang="es" ', page())
        self.assertIn(b'data-language="es" ', page())
        ls.save_settings({"language": "en"})
        self.assertIn(b'<html lang="en" ', page())
        self.assertIn(b'data-language="en" ', page())

    def test_every_setting_has_its_choice_in_the_page_and_its_colours_in_style_css(self):
        """A new setting value needs an entry in SETTINGS, one in web/src/settings/options.ts and, for colours, a CSS block."""
        js = (ls.ROOT / "web" / "src" / "settings" / "options.ts").read_text(encoding="utf-8")
        # Prettier writes attribute selectors with single quotes; either kind is the same selector.
        css = (ls.ROOT / "web" / "src" / "style.css").read_text(encoding="utf-8").replace("'", '"')
        for key, values in ls.SETTINGS.items():
            self.assertIn(f"key: '{key}'", js)
            for value in values:
                self.assertIn(f"value: '{value}'", js, f"{key} = {value}")
        for value in ls.SETTINGS["style"]:
            self.assertIn(f'[data-style="{value}"]', css)
        for value in ls.SETTINGS["lightPalette"][1:] + ls.SETTINGS["darkPalette"][1:]:  # the first is the style's own
            self.assertIn(f'[data-style][data-palette="{value}"]', css)
        for value in ls.SETTINGS["accent"][1:]:  # the first is the mode's own
            for mode in ("light", "dark"):
                self.assertIn(f'[data-accent="{value}"][data-mode="{mode}"]', css)
        for value in ls.SETTINGS["font"][1:]:  # the first is the style's own
            self.assertIn(f'[data-font="{value}"]', css)
        for value in ls.SETTINGS["textSize"][1:]:  # the first is 100 %
            self.assertIn(f'[data-text-size="{value}"]', css)

    def test_default_event_tags_come_with_the_config(self):
        tmp = fresh_dir()
        (tmp / "config.json").write_text(json.dumps({"metrics": []}), encoding="utf-8")
        self.assertEqual([t["key"] for t in ls.load_config()["eventTags"]], ["milestone", "change", "health", "travel", "work", "social"])


if __name__ == "__main__":
    unittest.main()
