"""Made-up sample data for trying Life Stats:  python lifestats.py --demo

Everything goes into a new temporary folder; your own data folder is never read or written. The numbers follow
a few simple habits (weekends, a cold, a new job, a running club), so the charts, records and correlations have
something to show.
"""
import json
import random
import sqlite3
from contextlib import closing
from datetime import date, timedelta

DAYS = 150
# (days ago, title, description, tags)
EVENTS = [
    (140, "Started a new job", "First weeks at the new office. Long days while I learn how everything works.", ["work", "change"]),
    (118, "Weekend in Lisbon", "Two days of walking, good food and too little sleep.", ["travel", "social"]),
    (97, "Caught the flu", "Four days in bed, then a slow week back.", ["health"]),
    (75, "Moved to a new flat", "Boxes everywhere for a week, but the commute is half as long.", ["change"]),
    (52, "Joined a running club", "Tuesday and Saturday mornings.", ["health", "social"]),
    (31, "Finished the online course", "Certificate done after three months of evenings.", ["milestone", "work"]),
    (12, "Parents came to stay", "A full weekend of family.", ["social"]),
]


def clamp(v, lo, hi, step):
    return max(lo, min(hi, round(v / step) * step))


def day_values(rnd, d, ago):
    """One plausible day. `ago` is how many days back it is, so the events above leave a trace."""
    weekend = d.weekday() >= 5
    new_job = 126 <= ago <= 140
    flu = 90 <= ago <= 97
    trip = ago in (117, 118)
    running = ago <= 52
    screen = clamp(rnd.gauss(3.6 + (0.6 if weekend else 0) + (0.8 if flu else 0) - (0.3 if running else 0), 0.7), 0.5, 9, 0.25)
    sleep = clamp(rnd.gauss(7.4 - 0.25 * (screen - 3.6) - (1.2 if trip else 0) + (0.5 if weekend else 0), 0.6), 4.5, 10, 0.5)
    stress = clamp(rnd.gauss(4.2 + (1.8 if new_job else 0) + (1.0 if flu else 0) - (0.6 if weekend else 0) - (0.4 if running else 0), 1.0), 1, 10, 0.25)
    exercise = (not flu) and rnd.random() < (0.75 if running and d.weekday() in (1, 5) else 0.38 + (0.15 if running else 0))
    happy = clamp(rnd.gauss(6.6 + 0.3 * (sleep - 7.4) - 0.35 * (stress - 4.2) + (0.6 if exercise else 0) + (1.2 if trip else 0) - (1.5 if flu else 0), 0.8), 1, 10, 0.25)
    sad = clamp(rnd.gauss(2.4 + 0.35 * (stress - 4.2) - 0.3 * (happy - 6.6) + (1.2 if flu else 0), 0.8), 0, 10, 0.25)
    # Anger is mostly "None"; stressful days make the other levels likelier.
    angry = rnd.choice((1, 1, 1, 2, 2, 3)) if rnd.random() < 0.06 + 0.05 * max(0.0, stress - 4.2) else 0
    return {
        "study": clamp(0 if flu else rnd.gauss(0.6 if weekend else 1.4, 0.8), 0, 16, 0.5),
        "reading": rnd.random() < (0.55 if weekend else 0.4),
        "journal": rnd.random() < 0.45,
        "screenTime": screen,
        "exercise": exercise,
        "sleep": sleep,
        "water": clamp(rnd.gauss(2.2 + (0.4 if exercise else 0), 0.4), 0, 6, 0.25),
        "diet": clamp(rnd.gauss(6.8 - (1.2 if trip else 0) + (0.4 if running else 0), 0.8), 1, 10, 0.25),
        "coffee": int(clamp(rnd.gauss(2.3 + (1 if new_job else 0) - (0.8 if weekend else 0), 0.9), 0, 20, 1)),
        "steps": int(clamp(rnd.gauss(5200 + (2500 if running and d.weekday() in (1, 5) else 0) + (6000 if trip else 0) - (3500 if flu else 0), 1800), 300, 30000, 1)),
        "alcohol": (3 if trip else 0) or (rnd.choice((1, 1, 2, 2, 3)) if rnd.random() < (0.3 if weekend else 0.06) else 0),
        "tidy": rnd.random() < (0.45 if weekend else 0.12),
        "satisfaction": clamp(happy + rnd.gauss(0.2, 0.5), 1, 10, 0.25),
        "happiness": happy,
        "stress": stress,
        "energy": int(clamp(rnd.gauss(6.5 + 0.4 * (sleep - 7.4) - (2.5 if flu else 0), 1.1), 1, 10, 1)),
        "anger": angry,
        "sadness": sad,
    }


def seed(data_dir, example_config, today=None):
    """Write a config and a database with DAYS of sample days and a few timeline events into `data_dir`."""
    today = today or date.today()
    rnd = random.Random(7)  # the same sample every time
    config = json.loads(example_config.read_text(encoding="utf-8"))
    config["startDate"] = (today - timedelta(days=DAYS)).isoformat()
    (data_dir / "config.json").write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    stamp = f"{today.isoformat()}T21:30:00"
    rows = []
    for ago in range(DAYS, 0, -1):
        d = today - timedelta(days=ago)
        if rnd.random() < 0.04:  # now and then a day isn't logged at all
            continue
        values = day_values(rnd, d, ago)
        if rnd.random() < 0.05:  # or a rating is left blank
            values["energy"] = None
        rows.append((d.isoformat(), json.dumps(values), stamp, stamp))
    with closing(sqlite3.connect(data_dir / "tracker.db")) as conn, conn:
        conn.executemany("INSERT INTO entries (day, data, created_at, updated_at) VALUES (?, ?, ?, ?)", rows)
        conn.executemany("INSERT INTO events (day, title, text, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                         [((today - timedelta(days=ago)).isoformat(), title, text, json.dumps(tags), stamp, stamp)
                          for ago, title, text, tags in EVENTS])
