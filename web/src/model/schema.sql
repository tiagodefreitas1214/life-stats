-- The Life Stats data model, schema version 5 (ADR 0026, which extends 0021, 0018, 0015, 0013 and 0011): the tables of every
-- device's SQLite database (ADR 0012). Until 0.7.0 it may change freely: the demo is rebuilt, nothing is migrated.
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
-- "Other" is a row too (key 'other', id derivedId('category', user_id, 'other')): exactly one live per profile, never
-- deleted or archived. Metrics in it have no category_id (null), and so does one whose category is gone; the row holds
-- only Other's name, colour and place.
CREATE TABLE categories (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  key         TEXT,                          -- a built-in category ('other', a template's group): its identity; null:
                                             -- the user's own
  name        TEXT NOT NULL DEFAULT '',      -- the user's own words; empty with a key: the key's words in the page's
                                             -- language
  color       TEXT,                          -- a colour's name (web/src/colors.ts); null: by its place in the list
  position    REAL NOT NULL,                 -- the order on the page
  archived_at TEXT,                          -- archived with its metrics (they name it in archived_with)
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- The user's own selections of metrics, in their own order ('Morning'); a metric can be in several.
CREATE TABLE lists (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  color       TEXT,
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
-- Its first day is its first live version's valid_from. Quitting is a goal ('none' in metric_goals), not a kind.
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
  template_key  TEXT,                        -- the built-in template it was made from ('sleep'), if any
  name_from_template INTEGER NOT NULL DEFAULT 0, -- 1: the name shows the template's words in the page's language, until
                                             -- the user changes it; `name` keeps the words of the day it was made
  hint_from_template INTEGER NOT NULL DEFAULT 0, -- the same for the hint
  better        TEXT NOT NULL DEFAULT 'neither',  -- which way is good: 'higher', 'lower' or 'neither'
  summary       TEXT,                        -- for amounts: 'total' or 'average' over a range; null for other types
                                             -- (ratings always average; yes/no and levels count days)
  in_records    INTEGER NOT NULL DEFAULT 1,  -- 1: shown in Records
  state         TEXT NOT NULL DEFAULT 'active',   -- 'active' or 'archived'; paused is worked out from metric_pauses
  archived_at   TEXT,
  archived_with TEXT,                        -- the category it was archived with, while archived
  deleted_with  TEXT,                        -- the category it was deleted with, while deleted
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT
);
CREATE INDEX metrics_category ON metrics (category_id);

-- When a metric was paused: its paused days are never asked for, and goals and streaks neither add nor break on them;
-- a value logged on one stays, and counts in averages and totals (step 5.11a).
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
-- version it was logged under. The version for a day is the live one with the latest valid_from on or before it.
-- Two groups of columns (ADR 0015):
--   - a new version from a day: type, input, a unit of another size, a rating's min and max, required, when_blank,
--     empty_value;
--   - edited in place, on every version with the same type and unit: the unit's spelling, the words, decimals, step,
--     increment, an amount's limits, time_format, log_control.
-- A version replaced on the day it starts is soft-deleted and stays readable: values logged under it point to it.
CREATE TABLE metric_versions (
  id             TEXT NOT NULL PRIMARY KEY,
  user_id        TEXT NOT NULL,
  metric_id      TEXT NOT NULL,
  valid_from     TEXT NOT NULL,              -- day
  type           TEXT NOT NULL,              -- 'bool', 'number', 'scale' or 'level'
  input          TEXT NOT NULL DEFAULT 'value',  -- 'value': one per day (metric_values); 'increment': +1 taps
                                             -- (metric_increments), the day's total derived
  increment      REAL,                       -- what one +1 adds (1 by default)
  unit           TEXT,
  min            REAL,                       -- a rating's lowest, or an amount's lower limit
  max            REAL,                       -- a rating's highest, or an amount's upper limit
  step           REAL,
  decimals       INTEGER,                    -- 0: whole numbers
  min_label      TEXT,                       -- for 'scale': the words at its lowest and highest end
  max_label      TEXT,
  yes_label      TEXT,                       -- for 'bool': the words for yes and no
  no_label       TEXT,
  time_format    TEXT,                       -- 'hm': shown as hours and minutes
  log_control    TEXT,                       -- how a rating or a typed amount is answered on the Log: 'bar', 'number'
                                             -- or 'buttons'; null: the automatic one (metrics/control.ts), which is
                                             -- also shown where the chosen one doesn't fit
  required       INTEGER NOT NULL DEFAULT 0, -- 1: every day needs an answer, and the days to fill in ask for it
  when_blank     TEXT NOT NULL DEFAULT 'blank',  -- an optional day with nothing logged: 'default' (empty_value, or a
                                             -- level metric's lowest level in use that day), 'blank' or 'last'
  empty_value    REAL,                       -- the number a default counts as: 0 for a yes/no's No or a +1 amount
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
  score        REAL NOT NULL,                -- the number it counts as in stats, kept when the order changes; the
                                             -- live levels of a metric have different scores
  key          TEXT,                         -- a template's level ('low'): its name and hint follow the page's
                                             -- language until the user changes either
  name         TEXT NOT NULL,
  hint         TEXT,
  color        TEXT,
  from_day     TEXT,                         -- day it was added; null: from the metric's start
  retired_from TEXT,                         -- day it stopped being offered; null: in use
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted_at   TEXT
);
CREATE INDEX metric_levels_metric ON metric_levels (metric_id);

-- A metric's goal, from a day on: a change applies from the day it's made, and earlier days keep the goal they had.
-- A row with no target and a direction other than 'none' ends the goal from its day. Seven kinds (ADR 0015):
--   reach, stay under, between: measure 'day', direction, target (target_high), period 'day'; weekdays or every_days;
--   number of days: measure 'day', days_count and days_limit, period 'week' or 'month'; the day's condition is
--     direction and target (1, a yes, for a yes/no);
--   total, average: measure 'total' or 'average', direction, target, period 'week', 'month' or 'year';
--   none at all: direction 'none' and strict; no target, target_high or ideal.
CREATE TABLE metric_goals (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  valid_from  TEXT NOT NULL,                 -- day
  measure     TEXT NOT NULL DEFAULT 'day',   -- 'day', 'total' or 'average'
  direction   TEXT NOT NULL DEFAULT 'at_least',  -- 'at_least', 'at_most', 'between' or 'none' (none at all)
  target      REAL,                          -- the goal: a number; 1 for a yes/no; a level's score for levels
  target_high REAL,                          -- the top of 'between'
  ideal       REAL,                          -- optional, beyond the target; a number of days with days_count
  period      TEXT NOT NULL DEFAULT 'day',   -- 'day', 'week', 'month' or 'year': what the goal is measured over
  days_count  INTEGER,                       -- how many days of the period meet the day's condition
  days_limit  TEXT,                          -- 'at_least' or 'at_most' that many days
  weekdays    INTEGER,                       -- the days it asks for: Monday 1, Tuesday 2 … Sunday 64; null: every day
  every_days  INTEGER,                       -- due every N days (2 to 365), counted from the last yes
  strict      INTEGER NOT NULL DEFAULT 0,    -- for 'none': 1, the first slip breaks the streak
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
-- same metric on the same day write the same row. A live row always holds a number or a level; clearing a value
-- deletes the row (deleted_at), and a day left blank on purpose is a skip (day_marks).
CREATE TABLE metric_values (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  metric_id   TEXT NOT NULL,
  day         TEXT NOT NULL,
  value       REAL,                          -- a number; yes/no as 1/0; null for a level, read through level_id
  level_id    TEXT,                          -- for a 'level' metric: the level chosen, whose score it counts as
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

-- A day marked by hand: a metric done or skipped on a day (skipped: left out on purpose, so the days to fill in stop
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

-- A day on which the user logged something that same day (a value, a +1, a "no" pressed on purpose): what the logging
-- streak counts. A day filled in later has no row, and a skip is not a log. It is stored because nothing else says
-- when something was written: created_at is never read as a day (ADR 0013). Written with the save, never on its own.
-- id = derivedId('logged_day', user_id, day), so two devices that log the same day write one row.
CREATE TABLE logged_days (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  day         TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT                           -- everything logged that day was taken back that same day
);
CREATE INDEX logged_days_day ON logged_days (day);

-- ── Quitting (Phase 6) ────────────────────────────────────────────────────────────────────────────────────────────

-- A run without the habit (a metric whose goal is 'none at all'), from its start to the relapse that ended it (an event of kind 'relapse').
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
                                             -- it carries the goal's tag
  goal_day    TEXT,                          -- for 'goal_reached': the day the app last gave it, the one the goal was
                                             -- reached on. While `day` is the same, it follows the goal; else the
                                             -- user moved it, and it stays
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
  color       TEXT,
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

-- Something to reach by a day the user chooses, or with no last day ("Year goals", ADR 0026). Not linked to metrics.
-- How far it is, and whether and when it was reached, is worked out from its entries and items (web/src/goals/) and
-- never stored; only what the user alone knows is: done_on and abandoned_on. A time is a whole number of its smallest
-- unit: seconds for 'ms', minutes for 'hm'.
CREATE TABLE year_goals (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  kind        TEXT NOT NULL,                 -- 'sum', 'value', 'average', 'checklist' or 'once' (done or not)
  name        TEXT NOT NULL,
  why         TEXT NOT NULL DEFAULT '',      -- why the user wants it
  tag_id      TEXT,                          -- one tag, or none
  icon        TEXT,                          -- an icon's name (web/src/icons/icons.ts)
  color       TEXT,                          -- a colour's name (web/src/colors.ts)
  first_day   TEXT NOT NULL,                 -- the term, both days included
  last_day    TEXT,                          -- null: until it is reached
  target      REAL,                          -- the number to reach; 'checklist': how many items, null: every one
  direction   TEXT,                          -- 'value' and 'average': which way is good, 'up' or 'down'
  counts      TEXT,                          -- 'value': 'end' (the last value, when the term ends) or 'any' (any value)
  start_value REAL,                          -- 'value': where it starts from; optional with 'any'
  unit        TEXT,
  decimals    INTEGER,                       -- 'sum', 'value' and 'average': 0 to 3; a time has 0
  time_format TEXT,                          -- 'ms' (24:30, in seconds), 'hm' (1:45, in minutes), or null: a number
  reminders   TEXT NOT NULL DEFAULT 'none',  -- 'none', 'half', 'thirds' or 'quarters' of the term
  reminders_from TEXT,                       -- day the reminders are spread from, when the last day changed; null: the
                                             -- first day
  checked_on  TEXT NOT NULL,                 -- day it was last checked (opened while it was waiting); starts as the
                                             -- day it was made, so reminders from before it are never shown
  on_timeline INTEGER NOT NULL DEFAULT 1,    -- 1: reaching it makes its event on the timeline
  done_on     TEXT,                          -- 'once': the day of "I did it"
  done_words  TEXT,                          -- 'once': what the user wrote then; its event's words
  abandoned_on TEXT,                         -- day it was abandoned; null again when it is taken up
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- What was done for a goal ('sum', 'value', 'average'), on the day it was done and not the day it was written: what
-- was added, the value of that day, or a result. Each +1 is a row of its own with a random id, so two offline devices
-- never lose one.
CREATE TABLE goal_entries (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  goal_id     TEXT NOT NULL,
  day         TEXT NOT NULL,                 -- within the goal's term
  amount      REAL NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX goal_entries_goal ON goal_entries (goal_id);

-- A checklist goal's items. They have no place of their own: the page shows them in alphabetical order (ADR 0027).
CREATE TABLE goal_items (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  goal_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  done_on     TEXT,                          -- day; null: not done yet
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX goal_items_goal ON goal_items (goal_id);

-- A goal's own History, as metric_changes is a metric's (ADR 0016), and simpler: a goal has no versions. What was done
-- (entries, ticks, "I did it") is not in it.
CREATE TABLE goal_changes (
  id          TEXT NOT NULL PRIMARY KEY,
  user_id     TEXT NOT NULL,
  goal_id     TEXT NOT NULL,
  device_id   TEXT NOT NULL,                 -- database_info.device_id of the device that made it
  field       TEXT NOT NULL,                 -- what was done: 'create', 'edit', 'undo', 'abandon', …
  before      TEXT,                          -- JSON
  after       TEXT,                          -- JSON
  created_at  TEXT NOT NULL,                 -- when it was made
  updated_at  TEXT NOT NULL
);
CREATE INDEX goal_changes_goal ON goal_changes (goal_id);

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

-- The only way data is erased: an explicit request by the user, made by the delete itself once its questions were
-- answered (ADR 0019). Each device carries it out (removing the rows for good) once the wait from requested_at has
-- passed, unless it was cancelled (a restore).
CREATE TABLE erase_requests (
  id           TEXT NOT NULL PRIMARY KEY,
  user_id      TEXT NOT NULL,
  target       TEXT NOT NULL,                -- 'metric', 'category', 'year_goal', 'event' or 'everything'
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
  origin         TEXT NOT NULL,              -- 'new' (nothing in it yet), 'demo' (filled by the demo) or 'user' (real
                                             -- data): import, export and sync tell them apart by this, never by
                                             -- guessing
  profile_id     TEXT NOT NULL,              -- the local profile: every synced row's user_id
  device_id      TEXT NOT NULL,              -- this device, for the change log
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
