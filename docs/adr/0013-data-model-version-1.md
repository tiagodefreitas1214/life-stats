# 0013. The data model, schema version 1

- **Status:** Accepted; its metric columns changed by [0015](0015-goals-defaults-and-schema-version-2.md); its
  separate erase superseded by [0019](0019-deleting-asks-for-the-erase.md); its look settings and `weekStart` replaced
  by [0020](0020-one-look-four-palettes.md); its year goals superseded by
  [0026](0026-year-goals-and-schema-version-5.md)
- **Date:** 2026-12-20
- **Extends** 0011 and replaces the parts listed under "What changes from 0011". Built on 0012 (a native SQLite file
  and SQLite WASM, PowerSync's client rules).

## Context

0011 settled the model's shape:

- one row per value;
- UUIDs made on the device;
- UTC times and local days;
- soft deletes;
- a Postgres twin.

Phase 4 now moves the app onto that model (0012), and the schema written now is the one 0.7.0's real users start on.
Every later phase needs places in it:

- **Phase 5:** the metric lifecycle.
- **Year goals.**
- **Phase 6:** quitting.
- **Phase 10:** sync.

A place added after 0.7.0 is a migration of real data. A place added now costs only an empty table. So version 1 has
a place for every planned feature, and it is a clean start: no importer of the old log, and no migrations. Until 0.7.0
it may change freely, and the demo is rebuilt.

## Decision

We will use **schema version 1**: 26 tables, 24 synced and 2 local, in these files of `web/src/model/`:

- **`schema.sql`**: the tables.
- **`types.ts`**: their row types.
- **`schema.ts`**: the links, closed sets and derived ids that SQL no longer enforces.
- **`check.ts`** (`checkModel`): checks those rules.
- **`ids.ts`, `day.ts`, `database.ts`, `settings.ts`, `read.ts`**: the rules below, as code.

### Rules for every table

- **Ids** are text UUIDs and never change.
  - `newId()` makes a random one, for something new in the world: an event, a +1, a goal.
  - `derivedId(kind, …parts)` makes a version 5 UUID from stable parts, for something two devices must agree on
    without talking: a metric's value on a day, a mark, a setting, a tag on an event or a goal, a list membership, a
    chain, a goal's "reached" event. Both devices write the same row, so sync merges instead of duplicating.
  - The namespace and the way parts are joined are fixed forever; a test pins one id.
- **Columns** are TEXT, INTEGER or REAL only (0012):
  - yes/no as 1/0;
  - JSON as text, only where the shape is open: a setting's value, a change's before and after.
- **SQL enforces almost nothing.** There are no foreign keys, CHECKs, unique indexes or triggers for the app's own
  logic (0012).
  - `schema.ts` declares every link, every closed set of values and every derived id.
  - `checkModel` finds dangling links, duplicates, wrong derived ids, values outside their set, malformed days and
    times, a value whose version or level is another metric's, a metric with no version, and chains that loop.
  - `NOT NULL` marks only what the Postgres twin will also require. A test checks that every required link is
    `NOT NULL` and every optional one isn't.
- **Times** (`*_at`) are UTC, ISO 8601. **Days** are local dates (change 3 below).
- **Positions are fractional** (REAL), in every table that has one (`positions.ts`).
  - A row moved or added is placed between its new neighbours: halfway between two, one less than the first, one
    more than the last, 0 in an empty group. So a move writes one row, and two devices reordering offline keep both
    moves.
  - When a gap has no room left (halfway equals a neighbour after dozens of moves into the same gap, or two equal
    neighbours), the group is renumbered 0, 1, 2… in one transaction. That is the only time a move writes many rows.
  - Equal positions (two devices placing into the same gap offline) are ordered by id, the same on every device.
- **Year goals and the Timeline are classified by tags only**; they have no category. Categories group metrics and
  nothing else. The built-in tags (those with a `key`, like 'health') are what Phase 8's badges are counted per.
- **Synced tables** have `id`, `user_id`, `created_at` and `updated_at`, plus `deleted_at` where rows can be deleted.
- **Local tables** are never synced and have no `user_id`: `database_info` and `device_settings`.

### The five changes from the planning chat

1. **No `erase_after`.** Deleting sets `deleted_at`: the row is hidden and its data is kept.
   - Erasing exists only as an explicit, separate action by the user: a row in `erase_requests` (what, which,
     `requested_at`, `cancelled_at`, `done_at`). Every device carries it out.
   - The undo window, if any, runs from `requested_at`; its length is Phase 5's choice, and zero is allowed.
   - Nothing else erases. No column schedules an erase, and a test checks that.
2. **+1 metrics store each tap as its own row** in `metric_increments`, with a random id.
   - The day's total is the sum of its live rows, never stored (`dayTotal`). Two offline devices adding +1 never lose
     one.
   - A hand correction is one more row for the difference (`source` 'manual'). Undoing a tap deletes its row.
   - Plain values stay one row per metric and day in `metric_values`, with the id derived from both.
   - The version's `input` ('value' or 'increment') says which table a day's value is in.
3. **A value's day is a local date** (`YYYY-MM-DD`) under the user's day start (4:00 today). It is chosen when the
   value is logged and stored as it is.
   - `dayOf(instant, dayStartsAtHour, timeZone)` reads only the wall clock's date and hour, so 03:59 is the day
     before, 04:00 the day itself, across every zone and clock change.
   - No day is ever computed from `created_at`, and a move to another time zone never moves a logged day.
4. **`user_id` before accounts is a local profile id.** It is made once, with the database (`database_info.profile_id`),
   and every synced row carries it from the first write. Phase 10 links it to an account. Two ways were weighed:
   - **(a) The cloud maps profiles to accounts.** An `account_profiles` table on Supabase, and row level security
     that allows the rows whose `user_id` is one of the account's profiles. No row is ever rewritten.
   - **(b) Rewrite every `user_id` to the account's id** at the first sign-in, in one transaction after a backup.
     This makes simpler RLS, but it rewrites and re-uploads every row. It would also change the ids derived from
     `user_id` (settings, whole-day marks), which must never change.

   **We pick (a).** When two devices each made a profile before signing in:
   - A device with no real data (an empty database, or one whose `origin` is 'demo') adopts the account's profile.
     It drops its own rows and takes the account's profile id. `database_info` is local, so this rewrites no synced
     row.
   - A device with real data (`origin` 'user') adds its profile to the account. Both profiles' rows then reach every
     device.
   - What should be one per user can then appear twice (a setting per profile, two metrics both called "Sleep"). A
     setting resolves to the latest `updated_at`; merging duplicate metrics is an explicit action, in its own Phase 10
     step.
5. **Settings are split by scope.** `user_settings` holds what follows the user and is synced. `device_settings`
   holds what stays on this device and is never synced. `settings.ts` lists every setting, and a test checks that
   none is missing:

   | Setting | Scope | Why |
   |---|---|---|
   | `language`, `weekStart`, `dayStartsAtHour`, `startDate`, `requiredFrom`, `eventMarkersOn` | user | What the data means, or how the user reads it anywhere |
   | `textSize`, `metricView`, `mode` | device | How this screen shows it; a phone and a desktop differ |
   | `style`, `lightPalette`, `darkPalette`, `accent`, `font` (the theme) | device | See below |
   | `metrics`, `categories`, `eventTags` (today's config) | tables | `metrics` and its history tables, `categories`, `tags` |

   **The theme is per device in version 1.** A dark desktop and a light phone can each look right. The cost: a theme
   chosen once doesn't follow the user. Moving it to 'user' later changes `settings.ts` and copies one row, not the
   schema.

### Where each feature lives

The tests are in `web/src/model/`: `features.test.ts` unless another file is named.

| Feature | Where | Test |
|---|---|---|
| **Phase 5** | | |
| Measurement versions; old values keep theirs | `metric_versions` (`valid_from`, `type`, `input`, `unit`, `min`/`max`/`step`/`decimals`, `stat`, labels…); `metric_values.version_id`, `metric_increments.version_id`; `versionOn` | measurement versions |
| Levels with ids, not positions | `metric_levels` (`position`, `score`, `name`, `hint`, `from_day`, `retired_from`); `metric_values.level_id` | levels with ids |
| Goal history, from the day of the change | `metric_goals` (`valid_from`, `direction`, `floor`, `target`, `period` ('day', 'week', 'month', 'year'), `frequency`); `goalOn` | goal history |
| Lifecycle: active, paused, archived, deleted | `metrics.state`, `archived_at`, `deleted_at`; `metric_pauses` (`from_day`, `to_day`); `pausedOn` | lifecycle |
| Erased only by an explicit, separate action | `erase_requests` | erasing |
| A change log | `metric_changes` (`device_id`, `field`, `before`, `after`, `valid_from`) | change log |
| Each value's version and source | `version_id`, `source` on `metric_values` and `metric_increments` | each value's version and source |
| Done and skipped days | `day_marks`: a metric on a day, or the whole day; paused and not-due days are derived | done and skipped days |
| +1 increments | `metric_increments`; `dayTotal` | +1 increments |
| Groups and order | `categories.position`; `metrics.category_id`, `position`; `lists`, `list_metrics.position`; every position fractional | groups and order; `positions.test.ts` |
| Priority | `metrics.priority` ('high', 'normal', 'low') | priority, chaining and templates |
| Chaining (habit stacking) | `metric_chains`: a metric follows a cue | same |
| Templates | `metrics.template_key`; the templates themselves are app code | same |
| **Year goals** | | |
| January to December, no other deadline | `year_goals.year` | not linked to metrics |
| A number to reach, a checklist, done once, a limit | `year_goals.kind`, with `target`, `unit`, `direction`, `measure` ('sum', 'latest', 'best') and `start_value`; `goal_items` for a checklist | each kind |
| Updated any time, with entries | `goal_entries` | each kind |
| Tags shared with the Timeline, the only way goals and events are classified | `tags` (built-in ones with a `key`), `event_tags`, `goal_tags`; no `category_id` on `year_goals` or `events` | tags are shared; classified by tags only |
| Reaching a goal makes a Timeline event with the goal's tags | `events` with `kind` 'goal_reached' and `goal_id`, its id derived from the goal (so only one); `event_tags` copied from the goal's tags | reaching a goal |
| Not linked to metrics | no `metric_id` on `year_goals` | not linked to metrics |
| States | `year_goals.state` ('open', 'reached', 'not_reached', 'dropped'), `closed_on`, `archived_at`, `deleted_at` | each kind |
| **Phase 6** | | |
| Quit metrics and their start dates | `metrics.kind` 'quit'; `quit_periods` (`started_on`, `started_at`, `ended_on`, `ended_at`, `relapse_event_id`); `events.kind` 'relapse' | a quit period |
| Their costs, with history | `metric_costs` (`valid_from`, `amount`, `currency`, `period`); `costOn` | same |
| **Sync, later** | | |
| A user id where it'll be needed | `user_id` on every synced row, the profile id | every synced row carries the profile id; `database.test.ts` |
| Ids that never change | text UUIDs, derived where two devices must agree | `ids.test.ts`; two devices logging; ids never change |
| Created and updated times | on every table | `schema.test.ts` |
| Demo or real data | `database_info.origin` | `database.test.ts` |
| **Any phase: the wrong day** | `dayOf` | `day.test.ts` |

**Left on purpose for numbered migrations after 0.7.0:**

- reminders and notifications (Phase 11);
- the game (Phase 8): its hooks are `metrics.template_key` and the built-in tags its badges are counted per;
- health-app connections (the 'health' source exists, the links to the apps don't);
- the account-to-profile map, which lives in the cloud (Phase 10).

**Not stored, derived on purpose:**

- a +1 day's total;
- paused and not-due days;
- streaks;
- the version, goal and cost in force on a day.

**Types in Postgres:** as in 0011, plus:

- REAL becomes `double precision`;
- the 0/1 flags become `boolean`;
- `user_id` becomes `uuid`.

### What changes from 0011

- **`user_id`:** null until accounts in 0011; now the profile id, from the first write.
- **Uniqueness:** the unique keys with `COALESCE(user_id, '')` are gone (0012's client rules). Derived ids and
  `checkModel` take their place.
- **A value:** it was JSON; now `value` REAL plus `level_id`, `version_id` and `source`.
- **A metric's definition:** `metrics.options` JSON is now columns of `metric_versions`, `metric_levels` and
  `metric_goals`.
- **Positions:** INTEGER in 0011; now fractional REAL.
- **Renamed or split tables:**
  - `skipped` becomes `day_marks`;
  - `events.tags` JSON becomes `event_tags`;
  - `config.*` settings become `user_settings` and `device_settings` by scope.
- **Dropped,** since there is no importer:
  - `events.legacy_id`;
  - `month_goals_archive`. 0.2.0's history stays in its `tracker.db` until 0.7.0's import decision (0012).
- **SQL:** "only SQL that SQLite on Python 3.9 runs" no longer applies. Python goes in step 4.4, and both engines
  are SQLite 3.55.
- **0011's files:** the model, the converter and their tests live in `web/src/model-0011/` until step 4.4c, after the
  `v0-python` tag keeps them.

## Consequences

- **No planned feature needs a migration of real data.** Each has a place now: a feature arrives as code that fills
  its tables.
- **26 tables, most empty until their phase.** The export (4.6) and `checkModel` cover all of them from day one, so an
  unused table can't rot unnoticed.
- **Reading a day takes more joins** (its version, its level). The indexes are on `day` and `(metric_id, day)`. The
  Repository reads a range at once, never a row at a time.
- **The Repository carries rules SQL used to enforce.** Its tests run `checkModel` after every write (4.2).
- **Derived ids depend on a fixed namespace.** Changing it would change every derived id, so a test pins one.
- **Two profiles under one account can show duplicates** until the user merges them (Phase 10).
- **Settled at acceptance** (20 Dec 2026):
  - *Chaining* is habit stacking: a metric follows a cue.
  - *Lists* are the user's own selections, apart from categories. A metric can be in several lists.
  - *Paused* has its own table, `metric_pauses`, instead of the draft's `paused_until`, so stats know every paused
    day, not only the current pause.
  - *Deleted* is `deleted_at`, the same in every table, not a fourth `state`.
  - Year goals and their events have no category (tags only); positions are fractional; a metric's goal can be
    measured over a year.
  - The additions to the draft: a level's `score`, the 'sum' measure, and `closed_on`.
