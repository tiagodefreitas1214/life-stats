# Before 0.7.0, the first usable version

What waits for that version, in one place, because the user's real data comes back with it. Until then nobody relies on the app
([rebuild mode](../../CLAUDE.md)). Whoever plans 0.7.0 starts here: each line is a named step or a decision of the user's.

- [ ] **The real folder.** Every build, release too, uses `%APPDATA%\LifeStats-dev`. The file moves to `%APPDATA%\LifeStats`, next to
      0.2.0's `tracker.db` ([ADR 0012](../adr/0012-where-the-database-lives.md)).
- [ ] **`--data` and 0.2.0's history.** The rule of `--data` about `tracker.db` is looked at again, together with the decision to import
      that history or not. The old `convert.ts` can be recovered from the `v0-python` tag (ADR 0012,
      [0014](../adr/0014-retire-the-python-server.md)).
- [ ] **Backups.** A third native command, `db_backup`, writes a consistent copy with SQLite's own backup into a folder that Rust picks,
      never one the page names. The app takes one before every schema migration. Until then the export is the only copy (ADR 0012).
- [ ] **Migrations.** Until 0.7.0 the data model changes with none, and an older database of the user's is refused and never changed
      ([ADR 0015](../adr/0015-goals-defaults-and-schema-version-2.md)). From 0.7.0 on a change is a numbered migration, in one
      transaction, after a `db_backup`.
- [ ] **“Start from zero”,** on the screen for a database of another version, empties the same file, so the copy the user saved is the only
      one left. By then the old file has to be kept (step S2.5).
- [ ] **Releases.** `.github/workflows/release.yml` is paused and runs only when it is started by hand. Its triggers come back, with tests
      of the new app installed, updated and uninstalled: those of the old one went with the server.
- [ ] **The identifier** of the app, `com.tiagodefreitas.lifestats`, is provisional ([ADR 0009](../adr/0009-desktop-app-dependencies.md)).
- [ ] **The version number,** which has stayed at 0.2.0 during the rebuild, in every place that `web/src/project.test.ts` compares.
