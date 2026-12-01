"""Server tests on throwaway databases (never your data).  Run with:  py -m unittest discover tests"""
import importlib.util
import json
import sqlite3
import tempfile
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


class Icons(unittest.TestCase):
    def test_icon_links_carry_the_file_date_so_a_new_logo_gets_a_new_address(self):
        fresh_dir()
        page = ls.page_with_settings(b'<html lang="en">\n<link rel="icon" href="icon.ico">\n<link rel="icon" href="icon.svg">')
        for name in ("icon.ico", "icon.svg"):
            stamp = int((ls.STATIC_DIR / name).stat().st_mtime)
            self.assertIn(f'href="{name}?v={stamp}"'.encode(), page)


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
                    "accent": "classic", "metricView": "cards"}
        self.assertEqual(ls.load_settings(), defaults)
        self.assertEqual(ls.save_settings({"style": "daylight"})["style"], "daylight")
        self.assertEqual(ls.save_settings({"darkPalette": "espresso", "accent": "teal"})["darkPalette"], "espresso")
        for bad in ({"style": "neon"}, {"font": "x"}, {}, ["style"], {"lightPalette": "midnight"}, {"accent": "#ff0000"}):
            with self.assertRaises(ValueError):
                ls.save_settings(bad)
        ls.SETTINGS_PATH.write_text('{"style": "neon", "mode": "dark", "accent": "teal"}', encoding="utf-8")  # an edited file
        self.assertEqual(ls.load_settings(), {**defaults, "mode": "dark", "accent": "teal"})
        page = ls.page_with_settings(b'<!doctype html>\n<html lang="en">\n<head>')
        self.assertIn(b'data-style="fieldnotes" data-mode-pref="dark" data-light-palette="default" data-dark-palette="default" '
                      b'data-accent="teal" data-metric-view="cards"', page)

    def test_every_setting_has_its_choice_in_settings_js_and_its_colours_in_style_css(self):
        """A new setting value needs an entry in SETTINGS, one in static/js/settings.js and, for colours, a CSS block."""
        js = (ls.STATIC_DIR / "js" / "settings.js").read_text(encoding="utf-8")
        css = (ls.STATIC_DIR / "style.css").read_text(encoding="utf-8")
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

    def test_default_event_tags_come_with_the_config(self):
        tmp = fresh_dir()
        (tmp / "config.json").write_text(json.dumps({"metrics": []}), encoding="utf-8")
        self.assertEqual([t["key"] for t in ls.load_config()["eventTags"]], ["milestone", "change", "health", "travel", "work", "social"])


if __name__ == "__main__":
    unittest.main()
