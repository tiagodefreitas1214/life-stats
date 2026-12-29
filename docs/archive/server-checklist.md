> **Archived on 29 December 2026** (step E.3), as it was. Nothing in it is open. Its links and paths are those of then.

# What the Python server did, and where each part went

Step 4.4a of Phase 4, written before `lifestats.py` and its tests are deleted in 4.4c (the last commit with them is
tagged `v0-python`). Every feature of the server and of the tools around it is in one of three states:

- **Ported:** the new app already does it, and the place is named.
- **Rebuilt in:** a named later step does it again, in the new design.
- **Dropped on purpose:** the new design doesn't need it, and the reason is given.

## The API (`/api/…`)

| What | State | Where, or why |
|---|---|---|
| `GET /api/config` (metrics, categories, event tags, start date) | Ported | `LocalRepository.getConfig` reads the data model's rows (`repository/local-config.ts`). Metrics come from the demo until Phase 5. |
| `GET` / `PUT /api/settings` | Ported | `getSettings` / `saveSettings`, split by scope into `user_settings` and `device_settings` (ADR 0013). |
| `GET /api/entries` (by range), `GET` / `PUT` / `DELETE /api/entries/<day>` | Ported | `getDays` (a range, or one day as a range of one), `saveDay`, `deleteDay` (soft delete: `deleted_at`). |
| `GET` / `POST /api/events`, `PUT` / `DELETE /api/events/<id>` | Ported | `listEvents`, `createEvent`, `updateEvent`, `deleteEvent`; ids are UUIDs. |
| `GET` / `POST /api/skipped`, `DELETE /api/skipped/<day>/<metric>` | Ported | `listSkipped`, `skip`, `unskip` (`day_marks`). |
| `GET /api/export/data.json`, `entries.csv`, `events.csv` | Ported (4.6) | Settings → Your data (`settings/YourData.tsx`, `web/src/backup/`): the whole database as JSON with the schema version, origin and profile, a CSV of days and one of the timeline, formula-escaped; downloads from the page, with a note that they aren't encrypted. |
| `POST /api/import` (another data folder, with a check, a backup and a conflict answer) | Dropped on purpose | No importer for the old log in the rebuild (rebuild mode). 4.6 imports the new format; importing 0.2.0's history is decided with the 0.7.0 list (ADR 0012). |
| `GET /api/health` | Dropped on purpose | It told the desktop app the sidecar was up; with no sidecar there is nothing to wait for (4.4b). |
| `POST /api/shutdown` and `--stop` | Dropped on purpose | Nothing runs in the background: the app is one process, and closing its window stops it. |
| 404 / 405 / JSON error answers | Dropped on purpose | No HTTP. The repository throws errors with messages a user can act on (`repository/rules.ts`), and the page shows them. |

## Rules on the data

| What | State | Where, or why |
|---|---|---|
| Values checked against each metric (type, min, max, step, levels, whole numbers) | Ported | `cleanValue` in `repository/rules.ts`, against the metric's version in force on that day; both repositories pass `contract.test.ts`. |
| The stale-config guard (a page with another list of metrics can't save) | Ported | `checkMetricList` in `rules.ts`, by metric id. |
| Events checked (day, title, tags) | Ported | `cleanEvent` in `rules.ts`. |
| Skips checked (a metric that is required on that day) | Ported | `checkSkip` in `rules.ts`. |
| Settings checked against their list of values (`SETTINGS`) | Ported | `checkSettings` against `settings/options.ts` (`SETTING_OPTIONS`); scope in `model/settings.ts`. |
| The 4:00 day start | Ported | The page's `dayOf(now, hour)` and the `dayStartsAtHour` setting; a value's day is a local date stored as is (ADR 0013, change 3). |
| `migrate_db` and `DATA_VERSION` (`PRAGMA user_version`) | Rebuilt in the 0.7.0 list | Schema version 1 is a clean start (`database_info.schema_version`). The first migration after 0.7.0 runs after a `db_backup` (ADR 0012), in one transaction. |
| `rename_keys`, `convert_levels` (old configs brought up to date) | Dropped on purpose | No old formats in the rebuild. Metrics have ids and versions, so a rename or a new level never rewrites values (ADR 0013). |
| `ensure_config` (`config.json` from `config.example.json`) | Dropped on purpose | There is no config file: metrics are rows. Until Phase 5, an empty database gets the demo (`repository/start.ts`); 5.13 replaces that with a welcome. |
| `config.json` re-read on every request | Dropped on purpose | The data is in one database; the page reads it through the repository. |
| Daily backups of `tracker.db` and `config.json` (30 kept) | Rebuilt in the 0.7.0 list | `db_backup`, a native command writing a consistent copy into a folder Rust picks (ADR 0012). Until then, the data is the demo's, and 4.6's export is the user's own copy. |
| One import at a time (`IMPORT_LOCK`) | Ported (4.6) | `importBackup` (`backup/import.ts`) is one transaction on the one connection. It fills an empty database or replaces the demo after a yes, and refuses a log of the user's own. |

## The page and the server around it

| What | State | Where, or why |
|---|---|---|
| Serving `web/dist/` | Ported (4.5) | Tauri serves the built page itself (`frontendDist`). In a browser, `vite preview` or `npm run dev`. |
| `page_with_settings`: the saved look on `<html>` for the first frame | Ported | `settings/look.ts` keeps a copy in `localStorage`, read by the inline script in `index.html` (4.3); the database stays the source of truth. |
| `?v=` on the icon links (a new logo gets a new address) | Dropped on purpose | The app's icons come from its bundle; the page's from `public/`, with Vite's own file names in a build. Revisit with the PWA in Phase 10 if a browser keeps an old icon. |
| The host check (`ALLOWED_HOSTS`, against DNS rebinding) | Dropped on purpose | No server listens: nothing to reach from another site. |
| Listening on 127.0.0.1 only | Dropped on purpose | No server listens. |
| Logging to `lifestats.log` | Dropped on purpose | No server process; errors show in the page. Revisit if the app needs a log of its own. |
| `--data DIR` | Ported (4.5) | The app's `--data` (`desktop/src-tauri/src/place.rs`), which refuses `%APPDATA%\LifeStats` and any folder holding a `tracker.db`. |
| `%APPDATA%\LifeStats` when packaged, `data/` from source | Ported (4.5) | Every build uses `%APPDATA%\LifeStats-dev` until 0.7.0 (ADR 0012). |
| `--port`, `--port-file`, `--parent-pid`, free port | Dropped on purpose | Only the sidecar needed them (4.4b deletes it). |
| `--app` and `--no-browser` (Edge window, default browser) | Dropped on purpose | The desktop app is the window; `npm run dev` is the browser. |
| `--demo` (made-up data in a temp folder, port 8766) | Ported | `web/src/demo/` makes the demo in the page's own database: an empty database gets it when the address asks (`?demo-days=N`, its length; 5.13b), or from the welcome screen's "Open the demo". |
| `demo.py` | Ported | `web/src/demo/` (4.2), seeded, the same metrics. |

## The tools and tests around the server

| What | State | Where, or why |
|---|---|---|
| The server exe (`build_server.py`, PyInstaller spec, pinned requirements with hashes, `smoke-server-exe.ps1`) | Dropped on purpose | No server (ADR 0008 is superseded in 4.4c). |
| The sidecar (`sidecar.rs`, `http.rs`), File → Import from a folder (`import.rs`), `smoke-desktop.ps1`, `test-installer.ps1` | Dropped in 4.4b | The app shows the page and its database; installs are tested again before 0.7.0. |
| The Python tests | Ported or dropped | Server tests go with the server. The rules that outlive it are in `web/src/project.test.ts` (4.4a): the identifier, Rust pins, the Tauri crate and CLI together, one version everywhere and the changelog, the installer's settings, no outside script in the app's pages, actions on Node 24, one icon, the page's tools pinned with their ADR line, every setting value with its CSS. ADR 0011's schema test goes with `model-0011/` in 4.4c; ADR 0013's model has its own tests in `web/src/model/`. |
| `release.yml` (installer on a `v*` tag) | Paused | Only `workflow_dispatch` until 0.7.0 (4.4a), so the `v0-python` tag and pull requests don't start it. |
| `test_the_old_launcher_is_gone` (`make-shortcut.ps1`) | Dropped on purpose | It guarded a launcher retired in 0.1.0 and the server it started; neither can come back. |
