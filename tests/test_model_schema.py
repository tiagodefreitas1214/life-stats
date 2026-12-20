"""ADR 0011's data model (web/src/model-0011/schema.sql, kept until step 4.4c) runs in the sqlite3 that comes with
Python, and holds the rows the model needs: one of each, the unique keys, and the links between tables."""
import re
import sqlite3
import unittest
from contextlib import closing
from pathlib import Path

SCHEMA = (Path(__file__).resolve().parent.parent / "web" / "src" / "model-0011" / "schema.sql").read_text(encoding="utf-8")
TABLES = ["categories", "metrics", "metric_values", "skipped", "events", "user_settings", "month_goals_archive"]
NOW = "2026-12-08T20:30:00Z"


def database():
    conn = sqlite3.connect(":memory:")
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    return conn


def insert(conn, table, **values):
    """Insert a row with the columns every table has, plus `values`."""
    row = {"user_id": None, "created_at": NOW, "updated_at": NOW, "deleted_at": None, **values}
    names = ", ".join(row)
    marks = ", ".join("?" for _ in row)
    conn.execute(f"INSERT INTO {table} ({names}) VALUES ({marks})", list(row.values()))


def one_of_each(conn):
    insert(conn, "categories", id="c1", key="body", label="Body & health", position=0)
    insert(conn, "metrics", id="m1", key="sleep", label="Sleep", type="number", stat="avg", category_id="c1",
           position=0, options='{"unit": "h"}')
    insert(conn, "metric_values", id="v1", day="2026-12-07", metric_id="m1", value="7.5")
    insert(conn, "metric_values", id="v2", day="2026-12-08", metric_id="m1", value=None)  # left blank
    insert(conn, "skipped", id="s1", day="2026-12-06", metric_id="m1")
    insert(conn, "events", id="e1", legacy_id=3, day="2026-12-01", title="Cold", text="Stayed home.", tags='["health"]')
    insert(conn, "user_settings", id="u1", key="style", value='"graphite"')
    insert(conn, "month_goals_archive", id="g1", month="2026-05", goals="[]", reflection=None, reviewed_at=None)


class Schema(unittest.TestCase):
    def test_it_runs_in_pythons_sqlite_and_holds_a_row_in_each_table(self):
        with closing(database()) as conn:
            one_of_each(conn)
            names = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid")]
            self.assertEqual(names, TABLES)
            for table in TABLES:
                self.assertGreaterEqual(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 1, table)
            self.assertIsNone(conn.execute("SELECT value FROM metric_values WHERE id = 'v2'").fetchone()[0])
            # defaults: an event with no title or tags
            conn.execute("INSERT INTO events (id, day, text, created_at, updated_at) VALUES ('e2', '2026-12-02', 'x', ?, ?)",
                         (NOW, NOW))
            self.assertEqual(conn.execute("SELECT title, tags FROM events WHERE id = 'e2'").fetchone(), ("", "[]"))

    def test_every_table_has_the_columns_every_row_needs(self):
        with closing(database()) as conn:
            for table in TABLES:
                columns = {r[1]: r for r in conn.execute(f"PRAGMA table_info({table})")}
                for name in ("id", "user_id", "created_at", "updated_at", "deleted_at"):
                    self.assertIn(name, columns, f"{table}.{name}")
                self.assertEqual(columns["id"][5], 1, f"{table}.id is the primary key")
                self.assertEqual(columns["created_at"][3], 1, f"{table}.created_at is NOT NULL")
                self.assertEqual(columns["user_id"][3], 0, f"{table}.user_id may be null until accounts exist")

    def test_unique_keys_hold_even_before_there_are_users(self):
        with closing(database()) as conn:
            one_of_each(conn)
            for table, values in [
                ("categories", dict(id="c2", key="body", label="Again", position=1)),
                ("metrics", dict(id="m2", key="sleep", label="Again", type="number", stat="avg", position=1)),
                ("metric_values", dict(id="v3", day="2026-12-07", metric_id="m1", value="8")),
                ("skipped", dict(id="s2", day="2026-12-06", metric_id="m1")),
                ("user_settings", dict(id="u2", key="style", value='"daylight"')),
                ("month_goals_archive", dict(id="g2", month="2026-05", goals="[]")),
            ]:
                with self.assertRaises(sqlite3.IntegrityError, msg=table):
                    insert(conn, table, **values)
            # another user's rows may use the same keys
            insert(conn, "categories", id="c3", user_id="someone-else", key="body", label="Body", position=0)

    def test_links_must_point_at_rows_that_exist(self):
        with closing(database()) as conn:
            one_of_each(conn)
            with self.assertRaises(sqlite3.IntegrityError):
                insert(conn, "metric_values", id="v9", day="2026-12-07", metric_id="no-such-metric", value="1")
            with self.assertRaises(sqlite3.IntegrityError):
                insert(conn, "metrics", id="m9", key="x", label="X", type="bool", stat="count", category_id="nope",
                       position=1)

    def test_nothing_that_sqlite_on_python_3_9_or_postgres_would_refuse(self):
        sql = re.sub(r"--[^\n]*", "", SCHEMA).upper()
        for word in ("STRICT", "RETURNING", "GENERATED", "AUTOINCREMENT", "WITHOUT ROWID"):
            self.assertNotIn(word, sql)
        self.assertTrue(all(f"CREATE TABLE {t} (" in SCHEMA for t in TABLES))


if __name__ == "__main__":
    unittest.main()
