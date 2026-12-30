# model/, db/, backup/ and demo/: the rows and where they live

## model/

- **The data model is schema version 6** (`schema.sql`, `types.ts`; ADR 0013, 0015, 0018, 0021, 0026, 0027). Until 0.7.0 it may change freely, with no
  migration. A change of it is a new version and an ADR.
- **SQL enforces almost nothing:** PowerSync's client rules (ADR 0012) leave no foreign keys, CHECKs or unique indexes. A new rule goes in
  `checkModel` (`check.ts`), which the import and the tests run; one of a metric's definition in `metrics/validate.ts`, and one of a year
  goal in `goals/validate.ts`. How long a text and how big a number can be is in `limits.ts`.
- **A new table or column needs:** `schema.sql`, `types.ts`, and its scope, links and closed values in `schema.ts` (the erase finds its
  tables from the links).
- **The built-in tags are in `tags.ts`**, with their groups, colours and names in both languages; their rows have ids that come from
  their keys. Every name a user's tag can't have is worked out there, for the planner and for `checkRows`.
- **"Other" is a row** (key 'other', with a derived id, one live per profile). Every new database gets it, and a metric in it keeps
  `category_id` null.
- **A day is the user's local date**, chosen when the value is logged and never worked out from a time (`day.ts`; it starts at 4:00,
  `DAY_START`, unless `dayStartsAtHour` is stored).
- **Ids are made on the device** (`ids.ts`): random, or derived where two devices must write the same row.

## db/

- **Every storage sits behind `driver.ts`** (ADR 0012): SQLite WASM on OPFS in a worker (`browser.ts`, `worker.ts`), the native file in the
  app (`native.ts`, through its two commands), in memory for the tests. The Repository never knows which.
- **The worker holds a lock**, so a second tab is refused instead of two pages writing one file.

## backup/

- **The export is the whole database as JSON**, with the schema version, the origin and the profile; and CSVs of the days and of the
  timeline, with formulas escaped.
- **The import never mixes two logs:** it fills an empty database, or replaces the demo after a yes, and refuses a user's. The whole file is
  checked first with `checkRows`; then one transaction.
- It works on the driver that `main.tsx` hands over (`files.ts`), below the Repository. Settings offers it (`settings/YourData.tsx`).

## demo/

- **Seeded, and it stores only what was logged**, no defaults: the same seed and days always give the same values. It is 150 days, or five
  years for the records' snapshot and the speed tests.
- **Between them its 23 metrics show every kind of goal, of "which days" and of a day with nothing logged.** Halfway, Energy's range goes
  from 0–5 to 0–10 and Water's goal goes up; Water is on a bar; a few days were filled in later (no `logged_days` row). The tests lean on
  this: a new kind of anything gets its metric here.
- **Its 14 year goals** (`goals.ts`) do the same for every kind, group and pace, with one that waits to be checked, one with no last day,
  one of three years and one that starts later. Their days are counted back from the demo's today, so `goals.test.ts` holds that on
  any day it is made. They are written through the planners, day by day, with their History and the events of the reached ones. One
  made before the demo's first day is left out.
