-- The Life Stats data model (ADR 0011): the tables every device's SQLite database will hold (PowerSync, ADR 0002)
-- and their Postgres twins on Supabase (ADR 0001). Plain SQL that SQLite on Python 3.9 runs as it is: no STRICT
-- tables, generated columns or RETURNING. The app doesn't use it yet; model/convert.ts fills it from today's export.
--
-- The same rules in every table:
--   id          a UUID, as text ('3f2b…'): made on the device, so a row needs no server to exist.  Postgres: uuid
--   user_id     whose row it is: null until accounts exist (Phase 9), then row level security reads it.  Postgres: uuid
--   created_at, updated_at, deleted_at
--               UTC times in ISO 8601 ('2026-12-08T20:30:00Z').  Postgres: timestamptz
--               A row is never removed: deleted_at marks it, so a deletion syncs like any other change.
--   day         a calendar day, 'YYYY-MM-DD', in the user's own time: the day a value or event belongs to.  Postgres: date
--   JSON        text holding JSON.  Postgres: jsonb
--   INTEGER, TEXT, REAL                                     Postgres: integer, text, double precision
-- Keys that must be unique per user use COALESCE(user_id, ''), so they hold before accounts exist too.

-- The groups metrics are shown in (config.json's "categories").
CREATE TABLE categories (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  key         TEXT NOT NULL,                 -- 'mind': what config.json and metrics call it
  label       TEXT NOT NULL,
  position    INTEGER NOT NULL,              -- the order on the page, from 0
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE UNIQUE INDEX categories_key ON categories (COALESCE(user_id, ''), key);

-- What the user logs (config.json's "metrics"). A metric no longer in the config, whose values are kept, is deleted.
CREATE TABLE metrics (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  key         TEXT NOT NULL,                 -- the key its values were logged under: 'sleep'
  label       TEXT NOT NULL,
  type        TEXT NOT NULL,                 -- 'bool', 'number', 'scale' or 'level'
  stat        TEXT NOT NULL,                 -- 'sum', 'count', 'countAtLeast' or 'avg'
  category_id TEXT REFERENCES categories (id),
  position    INTEGER NOT NULL,              -- the order on the page, from 0
  options     TEXT NOT NULL DEFAULT '{}',    -- JSON: the rest of its definition (unit, goal, levels, hint, …)
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE UNIQUE INDEX metrics_key ON metrics (COALESCE(user_id, ''), key);

-- One value of one metric on one day. A value left blank on purpose is a row whose value is null.
CREATE TABLE metric_values (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  day         TEXT NOT NULL,
  metric_id   TEXT NOT NULL REFERENCES metrics (id),
  value       TEXT,                          -- JSON: a number or true/false; null: left blank
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE UNIQUE INDEX metric_values_day_metric ON metric_values (day, metric_id);

-- A required value left out of Missing data on purpose.
CREATE TABLE skipped (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  day         TEXT NOT NULL,
  metric_id   TEXT NOT NULL REFERENCES metrics (id),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE UNIQUE INDEX skipped_day_metric ON skipped (day, metric_id);

-- The timeline.
CREATE TABLE events (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  legacy_id   INTEGER,                       -- its number in the old database, so old links and exports still match
  day         TEXT NOT NULL,
  title       TEXT NOT NULL DEFAULT '',
  text        TEXT NOT NULL DEFAULT '',
  tags        TEXT NOT NULL DEFAULT '[]',    -- JSON: a list of tag keys ('health')
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX events_day ON events (day);

-- Settings, one row each: the look (settings.json: 'style', 'accent', …) and config.json's other fields, under
-- 'config.<name>' ('config.startDate', 'config.eventTags', …).
CREATE TABLE user_settings (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,                 -- JSON
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE UNIQUE INDEX user_settings_key ON user_settings (COALESCE(user_id, ''), key);

-- The retired monthly goals, kept as they were: read-only, for the export.
CREATE TABLE month_goals_archive (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  month       TEXT NOT NULL,                 -- 'YYYY-MM'
  goals       TEXT NOT NULL,                 -- JSON, as the old table held it
  reflection  TEXT,
  reviewed_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE UNIQUE INDEX month_goals_archive_month ON month_goals_archive (COALESCE(user_id, ''), month);
