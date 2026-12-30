# Architecture decision records

One file per big decision, numbered in order. Start a new one from [0000-template.md](0000-template.md).
An Accepted ADR is never rewritten. To change a decision, write a new one that supersedes it.

| # | Decision | Status |
|---|---|---|
| [0001](0001-supabase-in-the-eu.md) | Supabase in the EU (Frankfurt): Postgres, auth, row level security | Accepted (target) |
| [0002](0002-powersync-local-sqlite.md) | PowerSync: SQLite on every device, synced with Supabase; UI behind a Repository interface | Accepted; the Repository interface is built (Phase 3), PowerSync and SQLite are the target |
| [0003](0003-react-typescript-ui.md) | React + TypeScript UI, keeping the 3 styles, light/dark modes, palettes and accents | Accepted; built (Phase 3); the look superseded by 0020 |
| [0004](0004-tauri-desktop-capacitor-mobile.md) | Tauri for desktop (Windows first), Capacitor for mobile (Android first) | Accepted; Tauri on Windows is built (Phase 2), Capacitor is the target |
| [0005](0005-security-option-1.md) | Security option 1: TLS, provider disk encryption, RLS, optional 2FA; no E2EE | Accepted |
| [0006](0006-english-mit-no-personal-data.md) | English in the repo; MIT if public; personal data never in the repo | Accepted; licence part superseded by 0007 |
| [0007](0007-public-source-all-rights-reserved.md) | Public repository, all rights reserved (no licence granted) | Accepted |
| [0008](0008-pyinstaller-server-exe.md) | PyInstaller packages the Python server as `lifestats-server.exe` (build time only, until Phase 4) | Superseded by 0014 |
| [0009](0009-desktop-app-dependencies.md) | Desktop app dependencies: Tauri, single-instance and dialog plugins, serde; no shell plugin, HTTP crate or page IPC | Accepted; "no page IPC" superseded by 0012; the dialog plugin removed with the import (step 4.4b); serde back for the storage commands (0012) |
| [0010](0010-frontend-toolchain.md) | The page lives in `web/`, built by Vite into `web/dist/`; its pinned tools and packages for Phase 3 | Accepted |
| [0011](0011-data-model.md) | The data model: one row per value, UUIDs, UTC times, soft deletes; mapped to Postgres; converted from today's formats with nothing lost | Accepted; extended by 0013, which replaces its schema; its converter removed by 0014 |
| [0012](0012-where-the-database-lives.md) | Where the database lives: one native SQLite file on the desktop (`rusqlite`, two commands), SQLite WASM on OPFS in a browser, one driver interface; PowerSync's client rules from day one | Accepted |
| [0013](0013-data-model-version-1.md) | The data model, schema version 1: a place for every planned feature (Phase 5, year goals, Phase 6, sync); +1 taps as rows, local days, a local profile id, settings by scope, fractional positions | Accepted; its metric columns changed by 0015; its separate erase superseded by 0019; its look settings and `weekStart` replaced by 0020; its year goals superseded by 0026 |
| [0014](0014-retire-the-python-server.md) | Retire the Python server: `lifestats.py`, its tests, the server exe and its CI jobs are deleted; Python is no longer a tool of the project (the `v0-python` tag keeps it) | Accepted |
| [0015](0015-goals-defaults-and-schema-version-2.md) | Goals, defaults and schema version 2: seven kinds of goal and which days, quitting as a goal, defaults read and never stored, ratings compared by percentage, versions split only by type or unit | Accepted; extended by 0018, 0022 and 0023 |
| [0016](0016-metric-history-and-undo.md) | A metric's history: one change row per create, edit and undo, with every row it touched column by column and the fields each version owns; undo as a change of its own, field by field | Accepted |
| [0017](0017-icons-copied-from-lucide.md) | Icons: about 60 of Lucide's SVG files copied unchanged at a pinned release, its ISC and MIT notices kept beside them and shipped in the built page; no dependency | Accepted |
| [0018](0018-schema-version-3.md) | Schema version 3: "Other" a row with a derived id, one per profile; categories archived; the category a metric went with; 'paused' no longer stored; a template's words that follow the language; 'category' erased; the origin 'new' | Accepted; extended by 0021 |
| [0019](0019-deleting-asks-for-the-erase.md) | Deleting asks for the erase: two questions (what goes, counted; then the name typed) for anything logged, at once with Undo for what has nothing; erased for good 7 days later unless restored; a category goes and comes back with exactly its metrics | Accepted; its two questions replaced by one in 0025 |
| [0020](0020-one-look-four-palettes.md) | One look with four palettes in light and dark, Inter only, instead of three styles with their palettes, accents, layouts and fonts; the week always runs Monday to Sunday | Accepted |
| [0021](0021-schema-version-4.md) | Schema version 4: how a rating or an amount is answered on the Log, as presentation, automatic when none is stored; one row per day logged that same day, for the streak; the day starts at 4:00 unless stored | Accepted |
| [0022](0022-a-month-judged-by-its-total.md) | In Stats, a calendar month or longer is judged by its total; a day and a week stay judged alone, and streaks and records don't change | Accepted; extended by 0024 for two picked dates |
| [0023](0023-a-blank-yes-or-no.md) | A yes or no can stay blank on a day with nothing logged, as the other answers; "required" and "if nothing is logged" are one question; no new schema version | Accepted |
| [0024](0024-two-picked-dates.md) | Two dates picked by hand, over a week, count every day in them, and their goal is worked out for that many days; two that are a month, or the days of another range, are that range | Accepted |
| [0025](0025-one-question-before-deleting.md) | One question before deleting, instead of two: what goes, "Archive instead", the export and the name typed, in one sheet; the page and the repository compare the name with the same function | Accepted |
| [0026](0026-year-goals-and-schema-version-5.md) | Year goals and schema version 5: a goal has a term of its own; whether and when it was reached is worked out from its entries, never stored; its own History; one list of tags for goals and events | Accepted; extended by 0027 |
| [0027](0027-a-checklist-with-no-positions.md) | Schema version 6: an item of a checklist has no position; the page shows them in the alphabetical order of its language | Accepted |
