#!/usr/bin/env python3
"""
Life Stats — a private, local log of the numbers behind your days.

Run it from the project folder:
    python lifestats.py          (macOS / Linux)
    py lifestats.py              (Windows)

Options:
    --app          open in its own Edge window (used by the taskbar shortcut)
    --no-browser   start the server without opening anything
    --stop         stop Life Stats when it is running in the background
    --data DIR     use another data folder (tests run on a copy of the data this way)
    --port N       use another port (default 8765); 0 picks a free one
    --demo         try it with made-up data in a temporary folder, on port 8766
  Used by the desktop app, which runs this server inside its own window:
    --port-file F  once the server is listening, write {"port": N, "pid": P} to F (removed on stop)
    --parent-pid P stop when process P (the app) ends, so the server never outlives it

It starts a small web server on http://localhost:8765 and opens your browser.
Everything you log is stored in data/tracker.db (SQLite) next to this file, and the metrics you
track are defined in data/config.json, created from config.example.json on first run.
Packaged as lifestats-server.exe (the Windows app), the data lives in %APPDATA%\\LifeStats instead
and no browser is opened.
Only the Python standard library is used — nothing to install.
"""

import argparse
import csv
import io
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
import webbrowser
from contextlib import closing
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

# Packaged by PyInstaller (lifestats-server.exe), the code and its files are unpacked into a temporary folder
# (sys._MEIPASS) at each start; run from source, they sit next to this file.
FROZEN = bool(getattr(sys, "frozen", False))
ROOT = Path(__file__).resolve().parent
RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", ROOT))
# The page is built by Vite from web/ into web/dist/ (ADR 0010); the exe carries that build as static/.
STATIC_DIR = RESOURCE_DIR / "static" if FROZEN else ROOT / "web" / "dist"
EXAMPLE_CONFIG = RESOURCE_DIR / "config.example.json"
LEGACY_CONFIG = ROOT / "config.json"  # where the config lived before it moved into data/
MAX_LOG_BYTES = 1_000_000

HOST = "127.0.0.1"
DEFAULT_PORT = 8765
DEMO_PORT = 8766  # so the demo can run next to your own Life Stats
KEEP_BACKUPS = 30  # one backup per day you open the app; older ones are pruned
MAX_EVENT_CHARS = 5000
MAX_TITLE_CHARS = 120
MAX_TAGS = 12
DATA_VERSION = 2  # the database format this code writes; see migrate_db


def default_data_dir(frozen=FROZEN, environ=os.environ):
    """Where the log lives when no --data is given.

    Run from source: data/ next to this file, as always. The packaged server can't keep data next to itself
    (it is unpacked into a new temporary folder at each start), so it uses %APPDATA%\\LifeStats, a fixed
    folder that also outlives uninstalling and reinstalling the app.
    """
    if not frozen:
        return ROOT / "data"
    base = environ.get("APPDATA")
    return (Path(base) if base else Path.home() / "AppData" / "Roaming") / "LifeStats"


def use_location(data_dir, port):
    """Point the app at a data folder and port. Tests and the demo use their own, never yours."""
    global DATA_DIR, CONFIG_PATH, SETTINGS_PATH, DB_PATH, BACKUP_DIR, LOG_PATH
    DATA_DIR = Path(data_dir).resolve()
    CONFIG_PATH = DATA_DIR / "config.json"
    SETTINGS_PATH = DATA_DIR / "settings.json"
    DB_PATH = DATA_DIR / "tracker.db"
    BACKUP_DIR = DATA_DIR / "backups"
    LOG_PATH = DATA_DIR / "tracker.log"
    use_port(port)


def use_port(port):
    """The port the server listens on. Requests must name it in their Host header (see Handler.route)."""
    global PORT, ALLOWED_HOSTS
    PORT = port
    ALLOWED_HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}


use_location(default_data_dir(), DEFAULT_PORT)

DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
}

# What the Settings tab can change, and the values each setting accepts; the first value is the default.
# A new setting needs an entry here and one in web/src/settings/options.ts.
SETTINGS = {
    "style": ("fieldnotes", "graphite", "daylight"),
    "mode": ("system", "light", "dark"),
    "lightPalette": ("default", "cream", "sand"),
    "darkPalette": ("default", "midnight", "espresso", "plum"),
    "accent": ("classic", "royal", "teal", "forest", "amber", "terracotta", "rose", "plum", "ink"),
    "metricView": ("cards", "rows"),
    "language": ("system", "en", "es"),  # system: the first of English and Spanish in the browser's languages
    "weekStart": ("monday", "sunday"),
    "font": ("default", "geist", "ibm-plex", "inter", "newsreader", "plus-jakarta-sans"),  # default: the style's own
    "textSize": ("normal", "small", "large"),
}

# The attribute on <html> each setting is written to, where the page's CSS and code read it.
SETTING_ATTRS = {
    "style": "data-style",
    "mode": "data-mode-pref",
    "lightPalette": "data-light-palette",
    "darkPalette": "data-dark-palette",
    "accent": "data-accent",
    "metricView": "data-metric-view",
    "language": "data-language",
    "weekStart": "data-week-start",
    "font": "data-font",
    "textSize": "data-text-size",
}

# Tags for timeline events, used when the config has no "eventTags" of its own.
DEFAULT_EVENT_TAGS = [
    {"key": "milestone", "label": "Milestone"},
    {"key": "change", "label": "Life change"},
    {"key": "health", "label": "Health"},
    {"key": "travel", "label": "Travel"},
    {"key": "work", "label": "Work & study"},
    {"key": "social", "label": "Social"},
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS entries (
    day         TEXT PRIMARY KEY,   -- YYYY-MM-DD
    data        TEXT NOT NULL,      -- JSON object: metric key -> value
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    day         TEXT NOT NULL,      -- YYYY-MM-DD
    title       TEXT NOT NULL DEFAULT '',
    text        TEXT NOT NULL,
    tags        TEXT NOT NULL DEFAULT '[]',  -- JSON list of tag keys
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_day ON events(day);
CREATE TABLE IF NOT EXISTS skipped_data (
    day         TEXT NOT NULL,      -- YYYY-MM-DD
    metric      TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    PRIMARY KEY (day, metric)
);
"""


# ---------------------------------------------------------------- storage

def connect():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def now():
    return datetime.now().isoformat(timespec="seconds")


def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    migrate_db()  # an existing database is brought up to date before anything is created
    with closing(connect()) as conn, conn:
        new = not conn.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'entries'").fetchone()
        conn.executescript(SCHEMA)
        if new:
            conn.execute(f"PRAGMA user_version = {DATA_VERSION}")


def copy_db(target):
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    with closing(connect()) as src, closing(sqlite3.connect(target)) as dst:
        src.backup(dst)


def migrate_db():
    """One-time changes to an existing database, tracked with PRAGMA user_version.

    1  converted data logged before November 2026. Every database in use is past it, so that code was
       retired; an older database is left exactly as it is, with a message in the log.
    2  turned achievements into timeline events: the table is renamed and gains a title and tags.
       Every entry keeps its date, text and times; titles start empty and nothing is invented.
    Each change runs after a backup that is never pruned, in one transaction: all of it or none of it.
    """
    with closing(connect()) as conn:
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        if "entries" not in tables:
            return  # a new database: init_db creates it at the current version
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        if version < 1 and conn.execute("SELECT 1 FROM entries LIMIT 1").fetchone():
            print("This database is from before version 1 of the data format and was left unchanged.")
            return
        if version < 2:
            if "achievements" in tables:
                copy_db(BACKUP_DIR / f"pre-migration-v2-{datetime.now():%Y-%m-%d-%H%M%S}.db")
            conn.execute("BEGIN IMMEDIATE")
            try:
                if "achievements" in tables:
                    conn.execute("ALTER TABLE achievements RENAME TO events")
                    conn.execute("ALTER TABLE events ADD COLUMN title TEXT NOT NULL DEFAULT ''")
                    conn.execute("ALTER TABLE events ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'")
                    conn.execute("DROP INDEX IF EXISTS achievements_day")
                conn.execute("PRAGMA user_version = 2")
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            if "achievements" in tables:
                print("Achievements are now timeline events, with room for a title and tags.")


def rename_keys(metrics):
    """Move values stored under a metric's old key (its "renamedFrom" list in the config) to its key.

    Runs at every start, but only writes while an old key is still in use, and only after a backup that
    is never pruned. All days change in one transaction. If a day already holds a value under both the
    old and the new key, nothing is changed and the log says which days, so no value is ever overwritten.
    """
    renames = {old: m["key"] for m in metrics for old in m.get("renamedFrom", [])}
    if not renames:
        return
    marks = ",".join("?" * len(renames))
    with closing(connect()) as conn:
        rows = [r for r in conn.execute("SELECT day, data FROM entries").fetchall()
                if any(old in json.loads(r["data"]) for old in renames)]
        skips = conn.execute(f"SELECT day, metric FROM skipped_data WHERE metric IN ({marks})", list(renames)).fetchall()
        if not rows and not skips:
            return
        updates, clashes = [], []
        for row in rows:
            values = json.loads(row["data"])
            if any(old in values and new in values for old, new in renames.items()):
                clashes.append(row["day"])
            # Rebuilt in the same order, so each value keeps its place.
            updates.append((json.dumps({renames.get(k, k): v for k, v in values.items()}), row["day"]))
        clashes += [r["day"] for r in skips if conn.execute(
            "SELECT 1 FROM skipped_data WHERE day = ? AND metric = ?", (r["day"], renames[r["metric"]])).fetchone()]
        if clashes:
            print("Renamed metrics left unchanged: these days have a value under both keys:", ", ".join(clashes))
            return
        copy_db(BACKUP_DIR / f"pre-rename-{datetime.now():%Y-%m-%d-%H%M%S}.db")
        with conn:  # one transaction: every day is renamed, or none is
            conn.executemany("UPDATE entries SET data = ? WHERE day = ?", updates)
            conn.executemany("UPDATE skipped_data SET metric = ? WHERE day = ? AND metric = ?",
                             [(renames[r["metric"]], r["day"], r["metric"]) for r in skips])
        print(f"Renamed metric keys on {len(updates)} days and {len(skips)} skipped values.")


def convert_levels(metrics):
    """Turn yes/no values stored for a metric that is now a "level" (None / Low / …) into levels.

    No becomes 0 and yes becomes the metric's "fromYes" level (1 when it has none). Runs at every start, but only
    writes while a yes/no is still stored, after a backup that is never pruned, and in one transaction.
    """
    levels = {m["key"]: m.get("fromYes", 1) for m in metrics if m.get("type") == "level"}
    if not levels:
        return
    with closing(connect()) as conn:
        updates = []
        for row in conn.execute("SELECT day, data FROM entries").fetchall():
            values = json.loads(row["data"])
            if any(isinstance(values.get(k), bool) for k in levels):
                for k, yes in levels.items():
                    if isinstance(values.get(k), bool):
                        values[k] = yes if values[k] else 0
                updates.append((json.dumps(values), row["day"]))
        if not updates:
            return
        copy_db(BACKUP_DIR / f"pre-levels-{datetime.now():%Y-%m-%d-%H%M%S}.db")
        with conn:
            conn.executemany("UPDATE entries SET data = ? WHERE day = ?", updates)
        print(f"Converted yes/no values to levels on {len(updates)} days.")


def backup_db():
    """Once per calendar day, copy the database and the config into data/backups/.

    Only these dated daily copies are pruned. The patterns spell out the date, so a one-time backup such as
    config-before-phase1-….json is never deleted and never takes the place of a daily copy.
    """
    stamp = date.today().isoformat()
    target = BACKUP_DIR / f"tracker-{stamp}.db"
    if target.exists():
        return
    copy_db(target)
    if CONFIG_PATH.exists():
        shutil.copyfile(CONFIG_PATH, BACKUP_DIR / f"config-{stamp}.json")
    for pattern in ("tracker-????-??-??.db", "config-????-??-??.json"):
        for old in sorted(BACKUP_DIR.glob(pattern))[:-KEEP_BACKUPS]:
            old.unlink()


def ensure_config():
    """Create data/config.json on first run: from where it used to live, otherwise from the example."""
    if CONFIG_PATH.exists():
        return
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if LEGACY_CONFIG.exists():
        shutil.copyfile(LEGACY_CONFIG, CONFIG_PATH)
    else:  # a fresh start: the log begins today, so earlier days never count as missed
        config = json.loads(EXAMPLE_CONFIG.read_text(encoding="utf-8"))
        config["startDate"] = date.today().isoformat()
        CONFIG_PATH.write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Created {CONFIG_PATH}")


# ---------------------------------------------------------------- import from a folder

IMPORT_LOCK = threading.Lock()  # one import at a time


class ImportConflict(Exception):
    """The data folder in use already holds a log, and replacing it wasn't asked for."""

    def __init__(self, message, details):
        super().__init__(message)
        self.details = details


def data_counts(conn):
    """Days logged, timeline events and skipped values in a database. Before version 2, events were achievements."""
    tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}

    def count(table):
        return conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] if table in tables else 0
    return {"days": count("entries"), "events": count("events") + count("achievements"), "skipped": count("skipped_data")}


def open_read_only(db_path):
    """A database opened so that nothing can be written to it, not even a journal file next to it."""
    return sqlite3.connect(f"{Path(db_path).resolve().as_uri()}?mode=ro", uri=True, timeout=10)


def check_import_source(folder):
    """The folder to import from, checked; returns its resolved path and its counts.

    It must be a whole path to an existing Life Stats data folder (a tracker.db and a config.json with metrics)
    that this version can read, and not the folder in use. Nothing in it is changed. Raises ValueError with a
    message the user can act on.
    """
    if not isinstance(folder, str) or not folder.strip():
        raise ValueError("choose the folder to import from")
    path = Path(folder.strip())
    if not path.is_absolute():
        raise ValueError(f"give the whole path of the folder to import, such as C:\\Users\\you\\life-stats\\data (not {folder})")
    if not path.is_dir():
        raise ValueError(f"there is no folder at {path}")
    path = path.resolve()
    if path == DATA_DIR:
        raise ValueError("that is the folder Life Stats is using now; choose the folder you want to bring in")
    missing = [name for name in ("tracker.db", "config.json") if not (path / name).is_file()]
    if missing:
        raise ValueError(f"{path} isn't a Life Stats data folder: it has no {' and no '.join(missing)}")
    try:
        config = json.loads((path / "config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ValueError(f"the config.json in {path} can't be read ({exc}). Nothing was imported") from exc
    if not isinstance(config, dict) or not isinstance(config.get("metrics"), list):
        raise ValueError(f"the config.json in {path} has no list of metrics. Nothing was imported")
    try:
        with closing(open_read_only(path / "tracker.db")) as conn:
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            if "entries" not in tables:
                raise ValueError(f"the tracker.db in {path} holds no Life Stats log. Nothing was imported")
            version = conn.execute("PRAGMA user_version").fetchone()[0]
            if version > DATA_VERSION:
                raise ValueError(f"the log in {path} was saved by a newer Life Stats (data format {version}); "
                                 "update this app first. Nothing was imported")
            if version < 1 and conn.execute("SELECT 1 FROM entries LIMIT 1").fetchone():
                raise ValueError(f"the log in {path} is from before November 2026 (data format 0) and can't be "
                                 "imported. Nothing was imported")
            return path, data_counts(conn)
    except sqlite3.DatabaseError as exc:
        raise ValueError(f"the tracker.db in {path} isn't a database Life Stats can read ({exc}). Nothing was imported") from exc


def current_counts():
    """The counts of the data folder in use (zero when it has no database yet)."""
    if not DB_PATH.exists():
        return {"days": 0, "events": 0, "skipped": 0}
    with closing(connect()) as conn:
        return data_counts(conn)


def write_whole(path, data):
    """Replace a file in one step, so it is never left half-written."""
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def backup_before_import():
    """Copy the whole data folder in use next to it, as <folder>-before-import-<time>, before an import changes it.

    It lies outside backups/, so it is never pruned. The database is copied with SQLite's backup API, like every
    other backup.
    """
    stamp = f"{datetime.now():%Y-%m-%d-%H%M%S}"
    target = DATA_DIR.with_name(f"{DATA_DIR.name}-before-import-{stamp}")
    n = 1
    while target.exists():
        n += 1
        target = DATA_DIR.with_name(f"{DATA_DIR.name}-before-import-{stamp}-{n}")
    target.mkdir(parents=True)
    if DB_PATH.exists():
        with closing(connect()) as src, closing(sqlite3.connect(target / "tracker.db")) as dst:
            src.backup(dst)
    for path in (CONFIG_PATH, SETTINGS_PATH):
        if path.is_file():
            shutil.copy2(path, target / path.name)
    if BACKUP_DIR.is_dir():
        shutil.copytree(BACKUP_DIR, target / "backups")
    return target


def import_folder(folder, overwrite=False, check=False, backups=True):
    """Bring a Life Stats data folder (an old data/, say) into the data folder in use.

    With check, only says what would be imported and what is there now. Otherwise, after a backup of the folder
    in use (backup_before_import), it copies tracker.db with SQLite's backup API, config.json and settings.json,
    and with backups the files in backups/, then brings the copy up to date like a start does (migrate_db,
    rename_keys, convert_levels) and compares the counts. A folder in use that already holds a log is only
    replaced with overwrite (ImportConflict otherwise). The source folder is opened read-only and never changed.
    """
    with IMPORT_LOCK:
        source, wanted = check_import_source(folder)
        before = current_counts()
        has_data = any(before.values())
        result = {"from": str(source), "source": wanted, "target": before, "targetHasData": has_data}
        if check:
            return result
        if has_data and not overwrite:
            raise ImportConflict(
                f"Life Stats already holds {before['days']} days, {before['events']} events and {before['skipped']} "
                "skipped values. Importing replaces them (a copy is kept first); confirm to go ahead", result)
        saved = backup_before_import()
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with closing(open_read_only(source / "tracker.db")) as src, closing(connect()) as dst:
            src.backup(dst)
        write_whole(CONFIG_PATH, (source / "config.json").read_bytes())
        if (source / "settings.json").is_file():
            write_whole(SETTINGS_PATH, (source / "settings.json").read_bytes())
        copied = 0
        if backups and (source / "backups").is_dir():
            BACKUP_DIR.mkdir(parents=True, exist_ok=True)
            for item in sorted((source / "backups").iterdir()):
                if item.is_file():
                    shutil.copy2(item, BACKUP_DIR / item.name)
                    copied += 1
        migrate_db()
        try:
            metrics = load_config()["metrics"]
            rename_keys(metrics)
            convert_levels(metrics)
        except (RuntimeError, KeyError) as exc:  # a broken config is reported on the page instead
            print(exc)
        after = current_counts()
        print(f"Imported {source}: {after['days']} days, {after['events']} events, {after['skipped']} skipped values; "
              f"the previous data is in {saved}")
        return {"from": str(source), "source": wanted, "target": after, "match": after == wanted,
                "backup": str(saved), "backupsCopied": copied}


def load_settings():
    """The saved settings, with the default for anything missing or no longer accepted."""
    try:
        saved = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        saved = {}
    if not isinstance(saved, dict):
        saved = {}
    return {key: saved[key] if saved.get(key) in allowed else allowed[0] for key, allowed in SETTINGS.items()}


def save_settings(changes):
    if not isinstance(changes, dict) or not changes:
        raise ValueError("send the settings to change as an object")
    for key, value in changes.items():
        if key not in SETTINGS:
            raise ValueError(f"unknown setting: {key}")
        if value not in SETTINGS[key]:
            raise ValueError(f"{key} must be one of: {', '.join(SETTINGS[key])}")
    settings = {**load_settings(), **changes}
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = SETTINGS_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")
    tmp.replace(SETTINGS_PATH)  # the file is replaced whole, never left half-written
    return settings


def page_with_settings(html):
    """Put every saved setting on <html> (SETTING_ATTRS), so the first frame is drawn in them.

    lang is the saved language, or "en" for "system": the page sets it to the browser's language when it starts.

    The icon links get the icon file's date as ?v=, so a new logo has a new address: Edge keeps the icon of an
    address it has seen (also for the taskbar) and would otherwise go on showing the old one.
    """
    st = load_settings()
    lang = "es" if st["language"] == "es" else "en"
    attrs = " ".join(f'{SETTING_ATTRS[key]}="{st[key]}"' for key in SETTINGS)
    tag = f'<html lang="{lang}" {attrs}>'
    html = html.replace(b'<html lang="en">', tag.encode("utf-8"), 1)
    for name in ("icon.svg", "icon.ico"):
        icon = STATIC_DIR / name
        if icon.exists():
            html = html.replace(f'href="/{name}"'.encode(), f'href="/{name}?v={int(icon.stat().st_mtime)}"'.encode())
    return html


def load_config():
    # Read on every request, so edits to config.json apply after a page reload.
    try:
        config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"config.json is not valid JSON: {exc}") from exc
    config.setdefault("eventTags", DEFAULT_EVENT_TAGS)
    return config


def entry_dict(row):
    return {
        "day": row["day"],
        "values": json.loads(row["data"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def event_dict(row):
    return {
        "id": row["id"],
        "day": row["day"],
        "title": row["title"],
        "text": row["text"],
        "tags": json.loads(row["tags"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def skipped_list(conn):
    rows = conn.execute("SELECT day, metric FROM skipped_data ORDER BY day, metric").fetchall()
    return [{"day": row["day"], "metric": row["metric"]} for row in rows]


def old_goals(conn):
    """The retired monthly goals stay in their table and are only read for the export."""
    found = conn.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'month_goals'").fetchone()
    if not found:
        return []
    return [{
        "month": row["month"],
        "goals": json.loads(row["goals"]),
        "reflection": row["reflection"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "reviewedAt": row["reviewed_at"],
    } for row in conn.execute("SELECT * FROM month_goals ORDER BY month")]


# ---------------------------------------------------------------- export

def csv_bytes(rows):
    out = io.StringIO(newline="")
    csv.writer(out).writerows(rows)
    return out.getvalue().encode("utf-8-sig")  # the BOM makes Excel read umlauts correctly


def csv_value(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "yes" if value else "no"
    return value


def csv_text(text):
    """Stop Excel running text as a formula. The JSON export keeps the exact text."""
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text


def entries_csv(rows, metrics):
    stored = [json.loads(row["data"]) for row in rows]
    known = [m["key"] for m in metrics]
    extra = sorted({key for values in stored for key in values} - set(known))
    labels = {m["key"]: m["label"] for m in metrics}
    table = [["Day"] + [labels.get(key, key) for key in known + extra] + ["Created", "Updated"]]
    for row, values in zip(rows, stored):
        table.append([row["day"]] + [csv_value(values.get(key)) for key in known + extra]
                     + [row["created_at"], row["updated_at"]])
    return csv_bytes(table)


def events_csv(rows, tags):
    labels = {t["key"]: t["label"] for t in tags}
    table = [["Day", "Title", "Tags", "Description", "Created", "Updated"]]
    for row in rows:
        names = "; ".join(labels.get(k, k) for k in json.loads(row["tags"]))
        table.append([row["day"], csv_text(row["title"]), csv_text(names), csv_text(row["text"]),
                      row["created_at"], row["updated_at"]])
    return csv_bytes(table)


# ---------------------------------------------------------------- validation

def valid_day(s):
    if not s or not DAY_RE.match(s):
        return False
    try:
        date.fromisoformat(s)
        return True
    except ValueError:
        return False


def clean_values(raw, metrics, existing):
    """Validate a day's values against config.json.

    Values for metrics that are no longer in config.json are kept, so removing
    a metric from the config never deletes old data. The page sends every metric of
    the config it loaded; when that list differs from the current one (a page left
    open while metrics were added, removed or renamed), nothing is saved, because a
    missing key would otherwise blank that metric for the day.
    """
    if not isinstance(raw, dict):
        raise ValueError("'values' must be an object")
    known = {m["key"] for m in metrics}
    if set(raw) != known:
        raise ValueError("this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved")
    out = {k: v for k, v in (existing or {}).items() if k not in known}
    for m in metrics:
        key, value = m["key"], raw.get(m["key"])
        if value is None:
            out[key] = m.get("emptyValue")
        elif m["type"] == "bool":
            if not isinstance(value, bool):
                raise ValueError(f"{key} must be true or false")
            out[key] = value
        elif m["type"] == "level":
            top = len(m.get("levels", [])) - 1
            if isinstance(value, bool) or not isinstance(value, (int, float)) or value != int(value) or not 0 <= value <= top:
                raise ValueError(f"{key} must be a whole number from 0 to {top}")
            out[key] = int(value)
        else:
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise ValueError(f"{key} must be a number")
            lo, hi = m.get("min", 0), m.get("max", 10**9)
            if not lo <= value <= hi:
                raise ValueError(f"{key} must be between {lo} and {hi}")
            if m.get("integer") and value != int(value):
                raise ValueError(f"{key} must be a whole number")
            step = m.get("step")
            if m["type"] == "scale" and step:
                k = (value - lo) / step
                if abs(k - round(k)) > 1e-9:
                    raise ValueError(f"{key} must go in steps of {step}")
            out[key] = value
    return out


def clean_skip(body, metrics):
    if not isinstance(body, dict):
        raise ValueError("body must be an object")
    day, keys = body.get("day"), body.get("metrics")
    if not isinstance(day, str) or not valid_day(day):
        raise ValueError("day must be a real date written as YYYY-MM-DD")
    required = {m["key"] for m in metrics if m.get("required")}
    if not isinstance(keys, list) or not keys or not all(isinstance(k, str) and k in required for k in keys):
        raise ValueError("metrics must list required metrics")
    return day, keys


def clean_event(body):
    """A timeline event: a real date that isn't in the future, a title or a description (or both), and tags.

    Tags are short keys, normally from "eventTags" in the config. Any short key is kept, so an event never
    loses a tag that was later taken out of the config.
    """
    if not isinstance(body, dict):
        raise ValueError("body must be an object")
    day, title, text, tags = body.get("day"), body.get("title", ""), body.get("text", ""), body.get("tags", [])
    if not isinstance(day, str) or not valid_day(day):
        raise ValueError("day must be a real date written as YYYY-MM-DD")
    if day > date.today().isoformat():
        raise ValueError("an event can't be dated in the future")
    if not isinstance(title, str) or not isinstance(text, str):
        raise ValueError("the title and the description must be text")
    title, text = title.strip(), text.strip()
    if not title and not text:
        raise ValueError("write a title or a description first")
    if len(title) > MAX_TITLE_CHARS:
        raise ValueError(f"a title can be at most {MAX_TITLE_CHARS} characters")
    if len(text) > MAX_EVENT_CHARS:
        raise ValueError(f"a description can be at most {MAX_EVENT_CHARS} characters")
    if not isinstance(tags, list) or len(tags) > MAX_TAGS or not all(isinstance(k, str) and 0 < len(k) <= 40 for k in tags):
        raise ValueError(f"tags must be a list of up to {MAX_TAGS} short names")
    return day, title, text, list(dict.fromkeys(tags))  # each tag once, in the order given


# ---------------------------------------------------------------- HTTP

# Run from source before the page was ever built (a fresh clone), the browser gets this instead of a bare 404.
NOT_BUILT_PAGE = b"""<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Life Stats</title>
<body style="font-family: system-ui, sans-serif; max-width: 40em; margin: 4em auto; line-height: 1.5">
<h1>The page hasn't been built yet</h1>
<p>Life Stats is running, but its page in <code>web/dist/</code> is missing. Build it once (it needs Node.js) and
reload this page:</p>
<pre>cd web
npm ci
npm run build</pre>
<p>Your data is fine: nothing was read or changed.</p>
</body></html>
"""


def static_file(path):
    """The file in the built page (STATIC_DIR) that a URL path asks for, or None when there is none or it lies outside.

    Both sides are resolved before they are compared. The packaged server's static/ sits in %TEMP%, which
    can be a short 8.3 path (C:/Users/RUNNER~1/…) while a resolved file path is the long one, and every page
    would then look like it was outside static/.
    """
    if path in ("", "/"):
        path = "/index.html"
    elif path == "/favicon.ico":  # browsers ask for it on their own
        path = "/icon.ico"
    base = STATIC_DIR.resolve()
    target = (base / path.lstrip("/")).resolve()
    try:
        target.relative_to(base)
    except ValueError:
        return None
    return target if target.is_file() else None


class Handler(BaseHTTPRequestHandler):
    server_version = "LifeStats/1.0"

    def log_message(self, fmt, *args):  # keep the terminal quiet
        pass

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_DELETE(self):
        self.route("DELETE")

    # -- helpers
    def send(self, status, body, ctype, filename=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")  # always fresh from disk, so an update shows on the next reload
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status, obj):
        self.send(status, json.dumps(obj).encode("utf-8"), "application/json; charset=utf-8")

    def read_json(self):
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            raise ValueError("expected a JSON body")
        length = int(self.headers.get("Content-Length") or 0)
        if length < 0:
            raise ValueError("invalid Content-Length")
        if length > 1_000_000:
            raise ValueError("request body too large")
        return json.loads(self.rfile.read(length) or b"null")

    # -- routing
    def route(self, method):
        if self.headers.get("Host") not in ALLOWED_HOSTS:
            return self.send_json(403, {"error": "forbidden host"})
        url = urlparse(self.path)
        parts = [p for p in url.path.split("/") if p]
        try:
            if parts[:1] == ["api"]:
                return self.api(method, parts[1:], parse_qs(url.query))
            if method != "GET":
                return self.send_json(405, {"error": "method not allowed"})
            return self.static(url.path)
        except ValueError as exc:
            self.send_json(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001 — report anything else to the page
            traceback.print_exc()
            self.send_json(500, {"error": f"server error: {exc}"})

    def static(self, path):
        target = static_file(path)
        if target is None and path in ("", "/", "/index.html") and not (STATIC_DIR / "index.html").exists():
            return self.send(503, NOT_BUILT_PAGE, "text/html; charset=utf-8")
        if target is None:
            return self.send_json(404, {"error": "not found"})
        ctype = CONTENT_TYPES.get(target.suffix, "application/octet-stream")
        body = target.read_bytes()
        if target.name == "index.html":
            body = page_with_settings(body)
        self.send(200, body, ctype)

    def api(self, method, parts, query):
        if parts == ["health"] and method == "GET":
            # For the desktop app to see that this server is up and is Life Stats. It reads no file, so a
            # broken config can't make the server look dead.
            return self.send_json(200, {"app": "life-stats", "ok": True})

        if parts == ["config"] and method == "GET":
            return self.send_json(200, load_config())

        if parts == ["settings"] and method == "GET":
            return self.send_json(200, load_settings())
        if parts == ["settings"] and method == "PUT":
            return self.send_json(200, save_settings(self.read_json()))

        if parts[:1] == ["entries"]:
            return self.entries(method, parts[1:], query)

        if parts[:1] == ["events"]:
            return self.events(method, parts[1:])

        if parts[:1] == ["skipped"]:
            return self.skipped(method, parts[1:])

        if parts[:1] == ["export"] and method == "GET":
            return self.export(parts[1:])

        if parts == ["import"] and method == "POST":
            # Used by the desktop app's File > Import from a folder; see import_folder.
            body = self.read_json()
            if not isinstance(body, dict):
                raise ValueError('send the folder to import as {"from": "C:\\\\path\\\\to\\\\data"}')
            try:
                return self.send_json(200, import_folder(body.get("from"), overwrite=body.get("overwrite") is True,
                                                         check=body.get("check") is True,
                                                         backups=body.get("backups") is not False))
            except ImportConflict as exc:
                return self.send_json(409, {"error": str(exc), **exc.details})

        if parts == ["shutdown"] and method == "POST":
            self.read_json()  # a JSON body can't be sent by a plain web form on another site
            self.send_json(200, {"stopping": True})
            # shutdown() waits for serve_forever to finish, so it can't run on this request's thread.
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return

        self.send_json(404, {"error": "unknown endpoint"})

    def entries(self, method, rest, query):
        if not rest and method == "GET":
            frm = query.get("from", ["0000-01-01"])[0]
            to = query.get("to", ["9999-12-31"])[0]
            if not (DAY_RE.match(frm) and DAY_RE.match(to)):
                raise ValueError("from/to must be YYYY-MM-DD")
            with closing(connect()) as conn:
                rows = conn.execute(
                    "SELECT * FROM entries WHERE day BETWEEN ? AND ? ORDER BY day", (frm, to)
                ).fetchall()
            return self.send_json(200, [entry_dict(r) for r in rows])

        if len(rest) != 1 or not valid_day(rest[0]):
            raise ValueError("day must be a real date written as YYYY-MM-DD")
        day = rest[0]

        with closing(connect()) as conn:
            if method == "GET":
                row = conn.execute("SELECT * FROM entries WHERE day = ?", (day,)).fetchone()
                return self.send_json(200, entry_dict(row) if row else None)

            if method == "PUT":
                body = self.read_json()
                if not isinstance(body, dict):
                    raise ValueError("body must be an object")
                row = conn.execute("SELECT data FROM entries WHERE day = ?", (day,)).fetchone()
                existing = json.loads(row["data"]) if row else {}
                values = clean_values(body.get("values"), load_config()["metrics"], existing)
                stamp = now()
                with conn:  # one transaction, committed before we answer
                    conn.execute(
                        """INSERT INTO entries (day, data, created_at, updated_at)
                           VALUES (?, ?, ?, ?)
                           ON CONFLICT(day) DO UPDATE
                           SET data = excluded.data, updated_at = excluded.updated_at""",
                        (day, json.dumps(values), stamp, stamp),
                    )
                # Answer with what is actually stored, read back from disk.
                row = conn.execute("SELECT * FROM entries WHERE day = ?", (day,)).fetchone()
                return self.send_json(200, entry_dict(row))

            if method == "DELETE":
                with conn:
                    conn.execute("DELETE FROM entries WHERE day = ?", (day,))
                return self.send_json(200, {"deleted": day})

        self.send_json(405, {"error": "method not allowed"})

    def events(self, method, rest):
        with closing(connect()) as conn:
            if not rest:
                if method == "GET":
                    rows = conn.execute("SELECT * FROM events ORDER BY day, id").fetchall()
                    return self.send_json(200, [event_dict(r) for r in rows])
                if method == "POST":
                    day, title, text, tags = clean_event(self.read_json())
                    stamp = now()
                    with conn:
                        cur = conn.execute(
                            "INSERT INTO events (day, title, text, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                            (day, title, text, json.dumps(tags), stamp, stamp),
                        )
                    row = conn.execute("SELECT * FROM events WHERE id = ?", (cur.lastrowid,)).fetchone()
                    return self.send_json(201, event_dict(row))
                return self.send_json(405, {"error": "method not allowed"})

            if len(rest) != 1 or not rest[0].isdecimal() or len(rest[0]) > 18:
                raise ValueError("event id must be a number")
            item = int(rest[0])
            if not conn.execute("SELECT 1 FROM events WHERE id = ?", (item,)).fetchone():
                return self.send_json(404, {"error": "no such event"})

            if method == "PUT":
                day, title, text, tags = clean_event(self.read_json())
                with conn:
                    conn.execute(
                        "UPDATE events SET day = ?, title = ?, text = ?, tags = ?, updated_at = ? WHERE id = ?",
                        (day, title, text, json.dumps(tags), now(), item),
                    )
                row = conn.execute("SELECT * FROM events WHERE id = ?", (item,)).fetchone()
                return self.send_json(200, event_dict(row))

            if method == "DELETE":
                with conn:
                    conn.execute("DELETE FROM events WHERE id = ?", (item,))
                return self.send_json(200, {"deleted": item})

        self.send_json(405, {"error": "method not allowed"})

    def skipped(self, method, rest):
        with closing(connect()) as conn:
            if not rest and method == "GET":
                return self.send_json(200, skipped_list(conn))

            if not rest and method == "POST":
                day, keys = clean_skip(self.read_json(), load_config()["metrics"])
                stamp = now()
                with conn:  # one transaction, so skipping a whole day can't half-apply
                    conn.executemany(
                        "INSERT OR IGNORE INTO skipped_data (day, metric, created_at) VALUES (?, ?, ?)",
                        [(day, key, stamp) for key in keys],
                    )
                return self.send_json(200, skipped_list(conn))

            if len(rest) == 2 and method == "DELETE":
                if not valid_day(rest[0]):
                    raise ValueError("day must be a real date written as YYYY-MM-DD")
                with conn:
                    conn.execute("DELETE FROM skipped_data WHERE day = ? AND metric = ?", (rest[0], rest[1]))
                return self.send_json(200, skipped_list(conn))

        self.send_json(405, {"error": "method not allowed"})

    def export(self, rest):
        name = rest[0] if len(rest) == 1 else None
        if name not in ("data.json", "entries.csv", "events.csv"):
            return self.send_json(404, {"error": "unknown export"})
        with closing(connect()) as conn:
            entries = conn.execute("SELECT * FROM entries ORDER BY day").fetchall()
            events = conn.execute("SELECT * FROM events ORDER BY day, id").fetchall()
            skipped, goals = skipped_list(conn), old_goals(conn)
        if name == "entries.csv":
            body = entries_csv(entries, load_config()["metrics"])
            return self.send(200, body, "text/csv; charset=utf-8", "life-stats-entries.csv")
        if name == "events.csv":
            body = events_csv(events, load_config()["eventTags"])
            return self.send(200, body, "text/csv; charset=utf-8", "life-stats-timeline.csv")
        body = json.dumps({
            "exportedAt": now(),
            "entries": [entry_dict(r) for r in entries],
            "events": [event_dict(r) for r in events],
            "skippedMissingData": skipped,
            "oldMonthlyGoals": goals,
        }, indent=2, ensure_ascii=False).encode("utf-8")
        return self.send(200, body, "application/json; charset=utf-8", "life-stats-data.json")


# ---------------------------------------------------------------- main

class Server(ThreadingHTTPServer):
    # On Windows, "reuse address" lets a second copy bind the same port, so two trackers would run
    # side by side. Without it the second start fails, and main() just opens the one already running.
    allow_reuse_address = sys.platform != "win32"


def find_edge():
    """Path to msedge.exe, or None. Edge ships with Windows but can live in either Program Files."""
    if sys.platform != "win32":
        return None
    try:
        import winreg
        key = r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe"
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                path = winreg.QueryValue(hive, key)
            except OSError:
                continue
            if path and Path(path).is_file():
                return path
    except ImportError:
        pass
    for var in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
        base = os.environ.get(var)
        path = Path(base) / "Microsoft" / "Edge" / "Application" / "msedge.exe" if base else None
        if path and path.is_file():
            return str(path)
    return None


def open_page(url, as_app):
    """Open the tracker: in its own Edge window with --app, otherwise in the default browser."""
    edge = find_edge() if as_app else None
    if edge:
        try:
            subprocess.Popen([edge, f"--app={url}"], close_fds=True)
            return
        except OSError:
            pass
    webbrowser.open(url)


def log_to_file():
    """Started without a console (pyw.exe, the shortcut): keep messages and errors in data/tracker.log."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if LOG_PATH.exists() and LOG_PATH.stat().st_size > MAX_LOG_BYTES:
        LOG_PATH.write_bytes(LOG_PATH.read_bytes()[-MAX_LOG_BYTES // 2:])
    sys.stdout = sys.stderr = open(LOG_PATH, "a", encoding="utf-8", buffering=1)
    print(f"--- started {now()}")


def stop_running():
    request = urllib.request.Request(
        f"http://{HOST}:{PORT}/api/shutdown", data=b"{}", method="POST",
        headers={"Content-Type": "application/json"},
    )
    try:
        urllib.request.urlopen(request, timeout=5).read()
        print("Life Stats stopped.")
    except OSError:
        print("Life Stats wasn't running.")


def write_port_file(path):
    """Tell the app that started this server which port it got (--port-file). Written whole or not at all,
    so the app never reads half a file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps({"port": PORT, "pid": os.getpid()}), encoding="utf-8")
    tmp.replace(path)


def wait_for_exit(pid, poll=1.0):
    """Return once process `pid` has ended. Returns False straight away if it can't be watched."""
    if sys.platform == "win32":
        import ctypes
        from ctypes import wintypes
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.OpenProcess.restype = wintypes.HANDLE
        kernel32.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
        kernel32.WaitForSingleObject.argtypes = (wintypes.HANDLE, wintypes.DWORD)
        kernel32.CloseHandle.argtypes = (wintypes.HANDLE,)
        synchronize, infinite, invalid_parameter = 0x00100000, 0xFFFFFFFF, 87
        handle = kernel32.OpenProcess(synchronize, False, pid)
        if not handle:
            # No such process means it has already ended; anything else (no access) means we can't watch it.
            return ctypes.get_last_error() == invalid_parameter
        try:
            kernel32.WaitForSingleObject(handle, infinite)
        finally:
            kernel32.CloseHandle(handle)
        return True
    while True:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return True
        except PermissionError:
            pass  # it exists, under another user
        time.sleep(poll)


def watch_parent(pid, stop):
    """Call stop() when process `pid` ends (--parent-pid), so a server started by the app never outlives it,
    even when the app crashes or is killed and can't ask it to stop."""
    def run():
        if wait_for_exit(pid):
            print(f"The app that started Life Stats (process {pid}) has closed, so the server stops too.")
            stop()
        else:
            print(f"Can't watch process {pid}; the server keeps running until it is asked to stop.")
    threading.Thread(target=run, name="watch-parent", daemon=True).start()


def parse_args(argv=None):
    p = argparse.ArgumentParser(description="Life Stats: a private, local log of the numbers behind your days.")
    p.add_argument("--app", action="store_true", help="open in its own Edge window")
    p.add_argument("--no-browser", action="store_true", help="start the server without opening anything")
    p.add_argument("--stop", action="store_true", help="stop Life Stats when it is running in the background")
    p.add_argument("--data", help="data folder (default: data/ next to this file; %%APPDATA%%\\LifeStats when packaged)")
    p.add_argument("--port", type=int, help=f"port (default: {DEFAULT_PORT}, or {DEMO_PORT} with --demo); 0 picks a free one")
    p.add_argument("--demo", action="store_true", help="try it with made-up data in a temporary folder; your data is not touched")
    p.add_argument("--port-file", help="once listening, write the port to this file as JSON (for the desktop app)")
    p.add_argument("--parent-pid", type=int, help="stop when this process ends (for the desktop app)")
    return p.parse_args(argv)


def chosen_port(args, default):
    return args.port if args.port is not None else default  # not `or`: 0 means "pick a free port"


def wants_browser(args, frozen=None):
    """Open a page on start? Never for the packaged server: the desktop app shows the page in its own window."""
    return not args.no_browser and not (FROZEN if frozen is None else frozen)


def main(argv=None):
    args = parse_args(argv)
    if args.demo:
        import tempfile
        import demo
        use_location(tempfile.mkdtemp(prefix="life-stats-demo-"), chosen_port(args, DEMO_PORT))
        init_db()
        demo.seed(DATA_DIR, EXAMPLE_CONFIG)
        print(f"Demo with made-up data in {DATA_DIR}. Your own data is not used.")
    else:
        use_location(args.data or default_data_dir(), chosen_port(args, DEFAULT_PORT))
    if sys.stdout is None or sys.stderr is None:
        log_to_file()
    if args.stop:
        return stop_running()
    open_browser = wants_browser(args)
    as_app = args.app

    ensure_config()
    init_db()
    try:
        rename_keys(load_config()["metrics"])
        convert_levels(load_config()["metrics"])
    except (RuntimeError, KeyError) as exc:  # a broken config is reported on the page instead
        print(exc)
    backup_db()

    try:
        httpd = Server((HOST, PORT), Handler)
    except OSError:
        url = f"http://localhost:{PORT}"
        print(f"Port {PORT} is already in use — Life Stats is probably already running.")
        print(f"Open {url} in your browser.")
        if open_browser:
            open_page(url, as_app)
        return 1
    use_port(httpd.server_address[1])  # with --port 0 the system picked it
    url = f"http://localhost:{PORT}"

    print("Life Stats is running")
    print(f"  Open:  {url}")
    print(f"  Data:  {DATA_DIR}")
    print("  Stop:  press Ctrl+C in this terminal, or run this file with --stop")
    if args.port_file:
        write_port_file(args.port_file)
    if args.parent_pid:
        watch_parent(args.parent_pid, httpd.shutdown)
    if open_browser:
        threading.Timer(0.6, open_page, args=(url, as_app)).start()
    try:
        httpd.serve_forever()
        print("Stopped." if args.demo else f"Stopped. Your data is safe in {DB_PATH}")
    except KeyboardInterrupt:
        print("\nStopped." if args.demo else f"\nStopped. Your data is safe in {DB_PATH}")
    finally:
        httpd.server_close()
        if args.port_file:
            Path(args.port_file).unlink(missing_ok=True)  # a port file left behind would point at nothing
        if args.demo:
            shutil.rmtree(DATA_DIR, ignore_errors=True)  # the made-up data goes with the demo
    return 0


if __name__ == "__main__":
    sys.exit(main())
