# 0009. Desktop app dependencies

- **Status:** Accepted; "no IPC from the page" superseded by [0012](0012-where-the-database-lives.md)
- **Date:** 2026-12-02

## Context

Phase 2 wraps Life Stats in a Tauri window (0004): the app starts `lifestats-server.exe` (0008) as a sidecar,
waits until it answers, shows its page, and stops it on close. Tauri itself is decided in 0004. Everything
else the app pulls in is a new dependency, and each one is code from outside that runs on the user's
computer, next to their log. So the list is kept short, every entry is pinned, and this record says why each
one is there.

Things the app needs beyond Tauri's core, and how they could be done:
- **A second launch must focus the first window.** Hand-written Windows code (a named mutex plus a message to
  the first window), or the official `tauri-plugin-single-instance`.
- **Starting and stopping the server.** The official `tauri-plugin-shell` (sidecar API), or Rust's own
  `std::process`. The plugin also exposes "run a program" to the web page through permissions, which this
  app never wants.
- **Talking to the server** (health check, shutdown, import): an HTTP crate (`reqwest`, `ureq`), or a few
  lines over `std::net::TcpStream`, since the server is always on 127.0.0.1, sends small JSON and closes the
  connection after each answer.
- **A folder picker and native confirmations** for "Import from a folder" (2.5): the official
  `tauri-plugin-dialog`, or hand-written Windows dialogs.
- **Reading the port file and JSON answers**: `serde` and `serde_json`, which Tauri already depends on.

## Decision

We will use these, each pinned to exactly one version (`=x.y.z` in `Cargo.toml`, an exact version in
`package.json`), with `Cargo.lock` and `package-lock.json` committed:

| Package | Version | Where | Why |
|---|---|---|---|
| `tauri` | 2.13.0 | Rust | The app shell (0004) |
| `tauri-build` | 2.8.0 | Rust, build only | Tauri's build step: embeds the config, the icons and the app's own pages, copies the sidecar |
| `tauri-plugin-single-instance` | 2.5.5 | Rust | A second launch focuses the first window |
| `tauri-plugin-dialog` | 2.9.0 | Rust, from 2.5 | The folder picker and confirmations of "Import from a folder" |
| `serde` | 1.0.229 | Rust | Reading the port file and the server's JSON (already in Tauri's tree) |
| `serde_json` | 1.0.154 | Rust | Same |
| `@tauri-apps/cli` | 2.13.0 | npm, dev only | Builds, runs and bundles the app; never installed globally |

And we will **not** use:
- `tauri-plugin-shell`: the sidecar is started with `std::process::Command` and stopped with `taskkill /T`,
  so no page can ever be given the right to run programs.
- An HTTP crate: `src/http.rs` is a small client for 127.0.0.1 only, with its own tests.
- `@tauri-apps/api` or any IPC from the page: the page comes from the local server and gets no access to the
  app's native functions. Native features (the import menu) live in Rust.

The Tauri bundler downloads NSIS and its Tauri plugins from GitHub the first time it builds an installer
(2.6). That is part of Tauri's own tooling and is covered by 0004.

This record covers Phase 2. The shell stays thin on purpose: in Phase 3 the server serves the React build,
and in Phase 4 Tauri stops starting a server at all; the import menu then gives way to the in-app import.
The app's identifier (`com.tiagodefreitas.lifestats`) is provisional and can change before the final name is
chosen (plan step 13.1). Changing it makes a new app for Windows (uninstall the old one first). The log in
`%APPDATA%\LifeStats` is not tied to it, and must never be: the uninstaller's "delete app data" option
removes `%APPDATA%\<identifier>`, so the identifier is never `LifeStats`. A test enforces this.

## Consequences

- Four Rust crates and one npm package beyond Tauri itself, all maintained by the Tauri team or as core Rust
  libraries. Their own dependencies are fixed by the lockfiles.
- Updates are by hand: change the pin, rebuild, run `cargo test` and `tools/smoke-desktop.ps1`, and note the
  new version here in a new ADR if a package is added or replaced. The Tauri CLI and the `tauri` crate move
  together (same minor version).
- Our own small HTTP client and process handling are code we maintain, with unit tests against fake servers
  and a smoke test of the real app. They go away with the server in Phase 4.
- `tauri-plugin-dialog` needs Rust 1.94 or newer (`rust-version` in `Cargo.toml`).
