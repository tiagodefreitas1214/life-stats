# 0012. Where the database lives: a native SQLite file on the desktop, SQLite WASM in a browser

- **Status:** Accepted
- **Date:** 2026-12-19
- **Replaces** 0009's "no IPC from the page". The rest of 0009 stands until step 4.4b removes the server. Builds on
  0002 (the Repository now, PowerSync for sync later).

## Context

From Phase 4 the page keeps the log in its own SQLite database, with no server (0002). Three things decide where that
database lives:

- **The WebView's own storage can't hold the log.** In Tauri, IndexedDB, OPFS and localStorage live in
  `%LOCALAPPDATA%\<identifier>`. The uninstaller's "Delete application data" box removes that folder. Changing the
  provisional identifier (plan step 13.1) would orphan it. PowerSync reports that it is reset on app updates. So on
  the desktop the database must be a native file the app opens itself.
- **The browser needs the same schema.** A plain browser (the dev server, Playwright, the PWA in Phase 10) has only
  SQLite compiled to WASM, and the same schema and the same Repository must run there.
- **Sync comes later.** It arrives in Phase 10 with PowerSync (0002), whose client has rules a schema must follow to
  be synced.

Two candidates were built on the throwaway branch `spike/4-0-storage`, on the same workload: a table shaped like the
new model's busiest one, with 5 years × 20 metrics = 36,500 values. The CI run [50547332297][run] holds the tests, the
timings and the survival proof. The survival proof ran on GitHub's Windows runners, never on a PC with Life Stats.

- **A. PowerSync's Tauri SDK** (`@powersync/tauri-plugin` 0.0.7 and the crate `tauri-plugin-powersync` 0.3.0, both
  alpha), used local-only, with `@powersync/web` in a browser. It gives the same JS API on both sides, with sync
  built in.
- **B. Our own native SQLite.**
  - On the desktop: `rusqlite` with SQLite bundled, behind two Tauri commands of our own, `db_query` and `db_batch`.
  - In a browser: the official SQLite WASM (`@sqlite.org/sqlite-wasm`, the `opfs-sahpool` VFS, in a worker).
  - `tauri-plugin-sql` was ruled out on paper: it runs an sqlx pool, so a `BEGIN … COMMIT` sent as separate calls
    may land on different connections.

The results (5-year timings are write all / save one day / read all):

| Criterion | A: PowerSync Tauri SDK | B: rusqlite + SQLite WASM |
|---|---|---|
| Survives an update (v1, then v2 installed over it with `/UPDATE`) | Yes | Yes |
| Survives an uninstall with "Delete application data" ticked (the folders it clears were gone), then a reinstall | Yes | Yes |
| Who chooses the file | The page: the plugin opens whatever path the page passes | Rust: the page never names a file |
| A batch failing half-way leaves nothing | Yes (`writeTransaction`) | Yes: one `BEGIN IMMEDIATE` per batch, proven by `cargo test`, Vitest, Playwright and the installed app |
| 5 years in the installed app | 2.7 s / 22 ms / 0.12 s; opens in about 50 ms | 0.8 s / 1.4 ms / 0.07 s; opens in 11 ms |
| 5 years in Edge on the CI runner | 2.8 s / 7 ms / 0.19 s (wa-sqlite) | 1.3 s / 7 ms / 0.15 s (OPFS) |
| Tests in CI | Playwright. Vitest would need `@powersync/node`, one more native package | Vitest on the same SQLite WASM in memory (0.8 s / 0.2 ms / 0.21 s); Playwright; `cargo test` on the commands |
| SQLite version | 3.51.3 natively (the crate pins `rusqlite` 0.39); wa-sqlite in a browser | 3.55.0 on both sides |
| Tables | Views over JSON by default: no constraints, indexes on plain columns only. Raw tables are possible | Plain tables |
| Build | Needs LLVM (libclang, for bindgen) and CMake, which this PC doesn't have. Pulls `reqwest`, `tokio` and `aws-lc-sys` into an app that doesn't sync yet. On CI, its job took 9.5 min | The C compiler already here. On CI, its job took 5 min |
| Maturity | Alpha; `updateSchema` unsupported; `connect()` only from Rust | `rusqlite` and the official SQLite WASM are mature; about 100 lines of our own Rust |
| Phase 10 sync | Built in | Added then (see below) |

The spike also kept a marker in the WebView's IndexedDB. On Windows it survived the update, but it was gone after
the uninstall with the box ticked, in both apps. PowerSync's report of a reset on updates may come from other
platforms or update paths. Either way, the WebView is no home for the log.

## Decision

**We will use B.** A stays plan B.

1. **The desktop database** is one SQLite file named `lifestats.sqlite`, never `tracker.db`. The app's Rust code
   opens it with `rusqlite` (`bundled`, so no system SQLite is needed), in WAL mode with `synchronous=NORMAL`.
   - **Where:** one Rust function decides the folder.
     - Until 0.7.0, every build, debug and release, uses `%APPDATA%\LifeStats-dev`. Switching to
       `%APPDATA%\LifeStats` is a named 0.7.0 task.
     - A test proves that no build resolves to `%APPDATA%\LifeStats`.
     - `--data DIR` picks another folder. It refuses `%APPDATA%\LifeStats` and any folder holding a `tracker.db`.
   - The folder sits in `%APPDATA%` but is not named after the identifier, so the uninstaller's box never touches
     it. The spike proved this with `%APPDATA%\LifeStats-spike`.
2. **The page reaches the database only through two commands.** They replace 0009's "no IPC".
   - `db_query(sql, params)` returns rows as objects. Reads run outside any transaction.
   - `db_batch(statements)` runs every statement in one `BEGIN IMMEDIATE` transaction, committed whole or rolled
     back whole. No transaction ever stays open across calls.
   - Parameters are text, integer, real or null; lists and objects are refused.
   - Neither command takes a file name. `ATTACH`, `VACUUM INTO` and extension loading are refused (the attach limit
     set to 0, extensions never enabled, plus an authorizer), each with a test, so the page can't reach any other
     file.
   - The two commands are declared in `build.rs`, and one capability file allows only them, next to core's
     defaults. `@tauri-apps/api` (`invoke`) is the page's only native import.
3. **One writer.**
   - On the desktop: one connection behind a lock, the single-instance plugin, and `locking_mode=EXCLUSIVE`. A second
     app on the same folder (a release build next to a debug one, say) is told "Life Stats is already open" and
     never becomes a second writer.
   - In a browser: `opfs-sahpool` holds the file exclusively, so a second tab can't open it (proven on the spike) and
     says the app is open in another tab.
4. **The browser** uses `@sqlite.org/sqlite-wasm` with the `opfs-sahpool` VFS in a dedicated worker. It needs no
   COOP/COEP headers. Vitest uses the same package in memory in Node, so the Repository's tests run on the real
   engine, the same SQLite version as the desktop's.
5. **One interface for both drivers**, `SqlDriver`: `query(sql, params)`, `batch(statements)`, `close()`.
   - The Repository (0002) is built on it and never knows which driver it has.
   - `main.tsx` picks the native driver under Tauri and WASM elsewhere.
6. **PowerSync's client rules from day one.**
   - Every id is text: a UUID, or an id derived from stable parts, such as a value's metric and day.
   - Columns are text, integer or real only: booleans as 0/1, JSON as text, times as ISO-8601 UTC text.
   - No foreign keys, `CHECK`s, unique indexes beyond the primary key, or triggers are relied on for the app's own
     logic. Phase 10's raw tables will need PowerSync's change-tracking triggers: those are sync infrastructure, not
     app logic, and this rule doesn't cover them.
   - The cost now: the Repository and its tests (`checkModel`) check uniqueness and links, not SQL.
   - What it buys: Phase 10 syncs these same tables, with no migration of anyone's data.
7. **Debug builds** use the identifier `com.tiagodefreitas.lifestats.dev` and the name "Life Stats (dev)".
   `tauri.dev.conf.json` sets them, passed by `npm run tauri dev`. So their single instance and WebView folder never
   meet the installed 0.2.0's. A test checks both identifiers.
8. **New dependencies**, each pinned to one exact version:

   | Package | Version | Where | Why |
   |---|---|---|---|
   | `rusqlite` (features `bundled`, `limits`, `hooks`) | 0.44.0 | Rust | Opens the file, with SQLite 3.55.0 compiled in; the attach limit and the authorizer |
   | `@sqlite.org/sqlite-wasm` | 3.55.0-build1 | npm | SQLite in a browser (OPFS) and in Vitest (in memory) |
   | `@tauri-apps/api` | 2.13.0 | npm | `invoke`, for the two commands; moves with the `tauri` crate |
   | `serde`, `serde_json` | 1.0.230, 1.0.157 | Rust | They replace 0009's 1.0.229 and 1.0.154: serde 1.0.229 has been yanked, so a new lockfile can't use it |

**Phase 10 (sync) with B.** PowerSync syncs tables it doesn't own as *raw tables*: the client schema names our
tables, and PowerSync's triggers queue their changes. There are two ways in, chosen then in their own ADR:

- the PowerSync core extension loaded into our own `rusqlite` connection, with sync run from Rust;
- or A's SDK, once it has left alpha, pointed at the same file.

In a browser, `@powersync/web` replaces SQLite WASM. Until the PWA, no user data lives in a browser, so nothing has to
move. Rows written before sync existed aren't in PowerSync's upload queue, so Phase 10 needs a one-time step that
queues them, with its own test.

**Plan B is A.** If B fails at something, for example if raw tables can't sit on our file, A takes its place behind
the same driver interface (the spike's `powersyncDriver`). The schema rules in point 6 keep that possible.

**The 0.7.0 list** (named tasks, before the first usable version):

- **The real folder.** The file moves to `%APPDATA%\LifeStats`, next to 0.2.0's `tracker.db`.
- **`--data` and 0.2.0's history.** The `--data` rule about `tracker.db` is revisited then, together with the
  decision to import 0.2.0's history or not. ADR 0011's `convert.ts` stays recoverable from the `v0-python` tag.
- **Backups.** They become a third native command, `db_backup`, in a named step before 0.7.0. The command writes a
  consistent copy with SQLite's own backup, into a folder Rust picks, never one the page names. The app takes one
  before every schema migration, as the server did. `VACUUM INTO` stays refused to the page.

## Consequences

- **The log is a plain file the user can see.** Neither the uninstaller nor an identifier change touches it, and a
  test and the 0.7.0 task keep it that way.
- **Copying that file is not a safe backup while the app runs.** In WAL mode, recent writes may still sit in
  `lifestats.sqlite-wal`, so a copy of `lifestats.sqlite` alone can miss them. Safe backups come from the app's own
  `db_backup` (the 0.7.0 list), or from a copy made while the app is closed.
- **No encryption at rest.** The file is protected by the Windows account, and by disk encryption if the user turns it
  on (0005 chose no end-to-end encryption). SQLCipher exists for `rusqlite` but not for the official SQLite WASM, so
  revisiting this means a new ADR.
- **About 100 lines of our own Rust**: two commands, the value conversion and the guards, each with `cargo test`.
  They are small enough to read in one sitting.
- **The page now has native access, which 0009 refused.** It is limited to two commands named in one capability, on
  the app's own database only: no file names, no `ATTACH`, no extensions. The page is still only the app's own
  bundle, with no outside scripts.
- **Two engines behind one interface.** They run the same SQLite version, tested by the contract tests in Vitest and
  by `cargo test` on the native side. SQL features newer than both stay off limits until both have them.
- **SQL constraints don't guard the data**; the Repository and `checkModel` do, with tests. A bug there could store
  a duplicate or a dangling link that SQL would have refused.
- **One tab at a time in a browser.** That is fine for dev and e2e; the PWA's tabs are Phase 10's question.
- **Phase 10 does more work than with A**: the sync driver, the raw tables, and queueing existing rows. A would bring
  sync now, but as an alpha, with a native toolchain (LLVM, CMake) and network crates in an app that doesn't sync
  yet.
- **Speed is not a concern**: in the installed app, B writes 5 years in 0.8 s, saves a day in 1.4 ms and
  reads the whole log in 0.07 s. In Edge, the same takes 1.3 s, 7 ms and 0.15 s.

[run]: https://github.com/tiagodefreitas1214/life-stats/actions/runs/50547332297
