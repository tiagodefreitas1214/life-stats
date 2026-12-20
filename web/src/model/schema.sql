-- The Life Stats data model, schema version 1 (ADR 0013, which extends 0011): the tables of every device's SQLite
-- database (ADR 0012). Until 0.7.0 it may change freely: the demo is rebuilt, nothing is migrated.
--
-- PowerSync's client rules hold from day one (ADR 0012), so Phase 10 syncs these same tables:
--   - every id is text: a random UUID, or a UUID derived from stable parts (model/ids.ts), so two devices that write
--     "the same thing" (a metric's value on a day) write the same row;
--   - columns are TEXT, INTEGER or REAL only: yes/no as 0/1, JSON as text;
--   - no foreign keys, CHECKs, unique indexes beyond the primary key, or triggers: the Repository and checkModel
--     (model/check.ts) check links, uniqueness and allowed values. NOT NULL marks what the Postgres twin also requires.
--
-- The columns every synced table has:
--   id          text UUID, made on the device, never changed                    Postgres: uuid
--   user_id     whose row it is: the local profile id (database_info), from the first write; Phase 10 maps profiles
--               to an account (ADR 0013) and never rewrites it                   Postgres: uuid
--   created_at, updated_at   UTC, ISO 8601 ('2026-12-19T20:30:00.000Z')          Postgres: timestamptz
--   deleted_at  set instead of removing the row (where rows can be deleted), so a deletion syncs. Deleting never
--               erases: only an erase request does (erase_requests).
-- Days ('YYYY-MM-DD') are the user's local calendar days under their day start (model/day.ts), stored as chosen and
-- never derived from a UTC time.                                                Postgres: date
-- The two local tables (database_info, device_settings) are never synced and have no user_id.
-- Positions are REAL and fractional (model/positions.ts): a moved row is placed halfway between its new neighbours, so
-- a move writes one row and two devices reordering offline don't collide. A group is renumbered 0, 1, 2… only when a
-- gap has no room left; equal positions are ordered by id.

-- ── Groups and order ──────────────────────────────────────────────────────────────────────────────────────────────

-- The groups metrics are shown in. Only metrics: year goals and the timeline are classified by tags.
CREATE TABLE categories (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  key         TEXT,                          -- a built-in category ('other'), whose name is translated; null: the user's
  name        TEXT NOT NULL DEFAULT '',      -- the user's own words; unused when key is set
  position    REAL NOT NULL,                 -- the order on the page
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- The user's own selections of metrics, in their own order ('Morning'); a metric can be in several.
CREATE TABLE lists (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  position    REAL NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- A metric in a list. id = derivedId('list_metric', list_id, metric_id): one row per pair, on every device.
CREATE TABLE list_metrics (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  list_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  position    REAL NOT NULL,                 -- its order within the list
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX list_metrics_list ON list_metrics (list_id);

-- ── Metrics and their history ─────────────────────────────────────────────────────────────────────────────────────

-- What the user logs: who it is and how it's shown. How it's measured is in metric_versions; its goal in metric_goals.
-- A deleted metric (deleted_at) is hidden and keeps every value; only an erase request removes them.
CREATE TABLE metrics (
  id            TEXT NOT NULL PRIMARY KEY,
  user_id       TEXT NOT NULL,
  name          TEXT NOT NULL,
  short_name    TEXT,                        -- for narrow places (charts, chips)
  icon          TEXT,
  color         TEXT,
  hint          TEXT,
  category_id   TEXT,
  position      REAL NOT NULL,               -- the order within its category
  priority      TEXT NOT NULL DEFAULT 'normal',   -- 'high', 'normal' or 'low'
  kind          TEXT NOT NULL DEFAULT 'build',    -- 'build' (a habit to do) or 'quit' (one to stop: Phase 6)
  template_key  TEXT,                        -- the built-in template it was made from ('sleep'), if any
  required      INTEGER NOT NULL DEFAULT 0,  -- 1: Missing data asks for it
  required_from TEXT,                        -- day: asked for from this day on
  tracked_from  TEXT,                        -- day: the first day it counts in stats
  in_records    INTEGER NOT NULL DEFAULT 1,  -- 1: shown in Records
  state         TEXT NOT NULL DEFAULT 'active',   -- 'active', 'paused' (see metric_pauses) or 'archived'
  archived_at   TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT
);
CREATE INDEX metrics_category ON metrics (category_id);

-- When a metric was paused: its paused days count neither as missed nor in its stats.
CREATE TABLE metric_pauses (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  from_day    TEXT NOT NULL,                 -- the first paused day
  to_day      TEXT,                          -- the last paused day, planned or past; null: until resumed
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX metric_pauses_metric ON metric_pauses (metric_id);

-- How a metric is measured, from a day on. A change of how it's measured starts a new version; each value keeps the
-- version it was logged under. The version for a day is the one with the latest valid_from on or before it.
CREATE TABLE metric_versions (
  id             TEXT NOT NULL PRIMARY KEY,
  user_id        TEXT NOT NULL,
  metric_id      TEXT NOT NULL,
  valid_from     TEXT NOT NULL,              -- day
  type           TEXT NOT NULL,              -- 'bool', 'number', 'scale' or 'level'
  input          TEXT NOT NULL DEFAULT 'value',  -- 'value': one per day (metric_values); 'increment': +1 taps
                                             -- (metric_increments), the day's total derived
  increment      REAL,                       -- what one +1 adds (1 by default)
  stat           TEXT NOT NULL,              -- 'sum', 'count', 'countAtLeast' or 'avg'
  unit           TEXT,
  min            REAL,
  max            REAL,
  step           REAL,
  decimals       INTEGER,                    -- 0: whole numbers
  threshold      REAL,                       -- for 'countAtLeast': what a day must reach
  empty_value    REAL,                       -- what a day with nothing logged counts as, if anything
  yes_label      TEXT,                       -- for 'bool': the words for yes and no
  no_label       TEXT,
  time_format    TEXT,                       -- 'hm': shown as hours and minutes
  counts_as_done INTEGER NOT NULL DEFAULT 1,  -- 1: a yes (or a value) counts toward the day's "done" on Log
  plain_count    INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  deleted_at     TEXT
);
CREATE INDEX metric_versions_metric ON metric_versions (metric_id, valid_from);

-- The levels of a 'level' metric, with ids: a value points at its level, so renaming or reordering a level never
-- changes what was logged. A retired level stays for the days that used it.
CREATE TABLE metric_levels (
  id           TEXT NOT NULL PRIMARY KEY,
  user_id      TEXT NOT NULL,
  metric_id    TEXT NOT NULL,
  position     REAL NOT NULL,                -- the order shown
  score        REAL NOT NULL,                -- the number it counts as in stats, kept when the order changes
  name         TEXT NOT NULL,
  hint         TEXT,
  from_day     TEXT,                         -- day it was added; null: from the metric's start
  retired_from TEXT,                         -- day it stopped being offered; null: in use
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted_at   TEXT
);
CREATE INDEX metric_levels_metric ON metric_levels (metric_id);

-- A metric's goal, from a day on: a change applies from the day it's made, and earlier days keep the goal they had.
-- A row with neither floor nor target ends the goal from its day.
CREATE TABLE metric_goals (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  valid_from  TEXT NOT NULL,                 -- day
  direction   TEXT NOT NULL DEFAULT 'at_least',  -- 'at_least' (a mark to reach) or 'at_most' (a limit to stay under)
  floor       REAL,                          -- the least that still counts
  target      REAL,
  period      TEXT NOT NULL DEFAULT 'day',   -- 'day', 'week', 'month' or 'year': what the goal is measured over
  frequency   INTEGER,                       -- times per period (3 a week); null: every day
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX metric_goals_metric ON metric_goals (metric_id, valid_from);

-- The change log: every change to a metric's definition, goal or state, from which device. Kept as history.
CREATE TABLE metric_changes (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  device_id   TEXT NOT NULL,                 -- database_info.device_id of the device that made it
  field       TEXT NOT NULL,                 -- 'name', 'goal', 'state', 'version', …
  before      TEXT,                          -- JSON
  after       TEXT,                          -- JSON
  valid_from  TEXT,                          -- day it applies from, for changes that have one
  created_at  TEXT NOT NULL,                 -- when it was made
  updated_at  TEXT NOT NULL
);
CREATE INDEX metric_changes_metric ON metric_changes (metric_id);

-- One metric that follows another (habit chaining: "after coffee, journal"). id = derivedId('chain', metric_id):
-- a metric follows at most one other; changing its cue changes this row.
CREATE TABLE metric_chains (
  id              TEXT NOT NULL PRIMARY KEY,
  user_id         TEXT NOT NULL,
  metric_id       TEXT NOT NULL,             -- the one that follows
  after_metric_id TEXT NOT NULL,             -- the cue
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  deleted_at      TEXT
);

-- ── What is logged ────────────────────────────────────────────────────────────────────────────────────────────────

-- One value of a metric on a day (input 'value'). id = derivedId('value', metric_id, day): two devices logging the
-- same metric on the same day write the same row. A value left blank on purpose is a row whose value is null.
CREATE TABLE metric_values (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  day         TEXT NOT NULL,
  value       REAL,                          -- a number; yes/no as 1/0; for a level, its score at the time
  level_id    TEXT,                          -- for a 'level' metric: the level chosen
  version_id  TEXT NOT NULL,                 -- the metric_versions row it was logged under
  source      TEXT NOT NULL DEFAULT 'manual',    -- 'manual', 'import' or 'health' (health apps, later)
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX metric_values_day ON metric_values (day);
CREATE INDEX metric_values_metric_day ON metric_values (metric_id, day);

-- One +1 (input 'increment'), each its own row with its own random id, so two offline devices adding +1 never lose
-- one. The day's total is the sum of its live rows, never stored. A hand correction is one more row for the
-- difference (source 'manual'); undoing a tap deletes its row.
CREATE TABLE metric_increments (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  day         TEXT NOT NULL,
  amount      REAL NOT NULL,
  version_id  TEXT NOT NULL,
  source      TEXT NOT NULL DEFAULT 'plus_one',  -- 'plus_one', 'manual', 'import' or 'health'
  created_at  TEXT NOT NULL,                 -- when it was tapped
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX metric_increments_metric_day ON metric_increments (metric_id, day);

-- A day marked by hand: a metric done or skipped on a day (skipped: left out on purpose, so Missing data stops
-- asking), or, with metric_id null, the whole day. Paused and not-due days are derived (metric_pauses, metric_goals),
-- never stored. id = derivedId('mark', metric_id, day), or derivedId('day_mark', user_id, day) for a whole day.
CREATE TABLE day_marks (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  day         TEXT NOT NULL,
  metric_id   TEXT,
  mark        TEXT NOT NULL,                 -- 'done' or 'skipped'
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX day_marks_day ON day_marks (day);

-- ── Quitting (Phase 6) ────────────────────────────────────────────────────────────────────────────────────────────

-- A run without the habit, from its start to the relapse that ended it (an event of kind 'relapse').
CREATE TABLE quit_periods (
  id               TEXT NOT NULL PRIMARY KEY,
  user_id          TEXT NOT NULL,
  metric_id        TEXT NOT NULL,
  started_on       TEXT NOT NULL,            -- day
  started_at       TEXT,                     -- UTC, when the hour matters ("clean for 5 hours")
  ended_on         TEXT,                     -- day; null: still going
  ended_at         TEXT,
  relapse_event_id TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  deleted_at       TEXT
);
CREATE INDEX quit_periods_metric ON quit_periods (metric_id);

-- What a habit being quit cost, from a day on (money saved = cost × time clean); a change keeps the history.
CREATE TABLE metric_costs (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  valid_from  TEXT NOT NULL,                 -- day
  amount      REAL NOT NULL,
  currency    TEXT NOT NULL,                 -- ISO 4217: 'EUR'
  period      TEXT NOT NULL,                 -- 'day', 'week' or 'month'
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX metric_costs_metric ON metric_costs (metric_id, valid_from);

-- ── The timeline and year goals ───────────────────────────────────────────────────────────────────────────────────

-- The timeline. Most events are notes the user writes; others come from the app, linked to what made them.
CREATE TABLE events (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  day         TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'note',  -- 'note', 'relapse', 'milestone', 'goal_reached' or 'metric_change'
  title       TEXT NOT NULL DEFAULT '',
  text        TEXT NOT NULL DEFAULT '',
  metric_id   TEXT,                          -- for 'relapse', 'milestone', 'metric_change'
  goal_id     TEXT,                          -- for 'goal_reached': id = derivedId('goal_reached', goal_id), once;
                                             -- it carries the goal's tags
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX events_day ON events (day);

-- Tags: how the timeline and year goals are classified (they have no category). The built-in tags (with a key) are
-- what Phase 8's badges are counted per.
CREATE TABLE tags (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  key         TEXT,                          -- a built-in tag ('health'), whose name is translated; null: the user's
  name        TEXT NOT NULL DEFAULT '',
  position    REAL NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- A tag on an event. id = derivedId('event_tag', event_id, tag_id).
CREATE TABLE event_tags (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  event_id    TEXT NOT NULL,
  tag_id      TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX event_tags_event ON event_tags (event_id);

-- A goal for one year, January to December, with no other deadline. Not linked to metrics.
CREATE TABLE year_goals (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  year        INTEGER NOT NULL,
  kind        TEXT NOT NULL,                 -- 'reach' (a number), 'checklist', 'once' (done once) or 'limit' (stay under)
  title       TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  position    REAL NOT NULL,
  target      REAL,                          -- 'reach' and 'limit'
  unit        TEXT,
  direction   TEXT,                          -- 'reach': 'up' (read 30 books) or 'down' (weigh 70 kg)
  measure     TEXT,                          -- how entries make progress: 'sum', 'latest' or 'best'
  start_value REAL,                          -- where a 'reach' goal started (82 kg)
  state       TEXT NOT NULL DEFAULT 'open',  -- 'open', 'reached', 'not_reached' or 'dropped'
  closed_on   TEXT,                          -- day it was reached, missed or dropped
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX year_goals_year ON year_goals (year);

-- An update to a year goal, any time: an amount (a 'sum'), a reading ('latest', 'best'), or a note.
CREATE TABLE goal_entries (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  goal_id     TEXT NOT NULL,
  day         TEXT NOT NULL,
  amount      REAL,
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX goal_entries_goal ON goal_entries (goal_id);

-- A checklist goal's items.
CREATE TABLE goal_items (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  goal_id     TEXT NOT NULL,
  title       TEXT NOT NULL,
  position    REAL NOT NULL,
  done_on     TEXT,                          -- day; null: not done yet
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX goal_items_goal ON goal_items (goal_id);

-- A tag on a year goal. id = derivedId('goal_tag', goal_id, tag_id).
CREATE TABLE goal_tags (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  goal_id     TEXT NOT NULL,
  tag_id      TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX goal_tags_goal ON goal_tags (goal_id);

-- ── Settings, erasing, the database itself ────────────────────────────────────────────────────────────────────────

-- The settings that follow the user to every device (model/settings.ts lists each setting's scope).
-- id = derivedId('user_setting', user_id, key): one row per setting.
CREATE TABLE user_settings (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,                 -- JSON
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT                           -- set: back to the default
);

-- The only way data is erased: an explicit request by the user, separate from deleting. Each device carries it out
-- (removing the rows for good) once any undo window from requested_at has passed, unless it was cancelled.
CREATE TABLE erase_requests (
  id           TEXT NOT NULL PRIMARY KEY,
  user_id      TEXT NOT NULL,
  target       TEXT NOT NULL,                -- 'metric', 'year_goal', 'event' or 'everything'
  target_id    TEXT,                         -- null for 'everything'
  requested_at TEXT NOT NULL,
  cancelled_at TEXT,
  done_at      TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

-- Local, never synced: the settings that stay on this device. id = derivedId('device_setting', key).
CREATE TABLE device_settings (
  id          TEXT NOT NULL PRIMARY KEY,
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,                 -- JSON
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- Local, never synced: one row (id 'database') about this database.
CREATE TABLE database_info (
  id             TEXT NOT NULL PRIMARY KEY,
  schema_version INTEGER NOT NULL,
  origin         TEXT NOT NULL,              -- 'demo' (filled by the demo) or 'user' (real data): import, export and
                                             -- sync tell them apart by this, never by guessing
  profile_id     TEXT NOT NULL,              -- the local profile: every synced row's user_id
  device_id      TEXT NOT NULL,              -- this device, for the change log
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
