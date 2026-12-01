# Development setup

The development environment for Life Stats, as checked on 2026-12-01 (engineering plan step 0.2, issue #2).

- **Machine:** Windows 11 Home (10.0.26300)
- **Shells:** PowerShell 5.1 and Git Bash
- **Package manager:** `winget` is available, so the install commands below use it

## Required tools

| Tool | Required version | Installed version | Status | Install command if missing |
|---|---|---|---|---|
| git | any recent | 2.53.0.windows.3 | OK | — |
| Python (`py` launcher) | 3.9+ | 3.13.7 (3.12 also installed) | OK | — |
| `python` on PATH | optional | not on PATH | missing (not needed) | Use `py` instead, or re-run the Python 3.13 installer and tick "Add python.exe to PATH" |
| Node.js | 22+ | v24.19.0 | OK | — |
| npm | comes with Node 22+ | 11.17.0 | OK | — |
| gh (GitHub CLI) | any recent, logged in | 2.106.0 (2026-11-25), logged in to github.com over HTTPS | OK | — |

## Needed later (not blocking)

| Tool | Needed for | Required version | Installed version | Status | Install command |
|---|---|---|---|---|---|
| WSL + Linux distro | Phase 9 | WSL 2 | not installed | missing | `wsl --install` (admin terminal, then reboot; installs Ubuntu by default). Check with `wsl -l -v` |
| Docker | Phase 2 | Docker Desktop on WSL 2 | not installed | missing | `winget install --id Docker.DockerDesktop -e` (install WSL first) |
| Rust (rustc, cargo) | Phase 9 | stable | not installed | missing | `winget install --id Rustlang.Rustup -e`. Rust on Windows also needs the MSVC C++ build tools, and rustup offers to install them |

## Tests

Run these from the repository root:

| Suite | Command | Result |
|---|---|---|
| Python server | `py -m unittest discover tests` | 15 tests, all pass |
| JavaScript records | `node --test` | 16 tests, all pass |

The Python tests print data-migration messages ("Converted yes/no values…"). These are expected output from the migration tests, not failures. The test run leaves the working tree unchanged.

## Status

All required tools are installed and both test suites pass (re-checked 2026-12-01). Docker, WSL and Rust are still to be installed before Phases 2 and 9.

If `gh` is "not recognized" in the VS Code terminal right after installing it, restart VS Code so new terminals pick up the updated PATH.
