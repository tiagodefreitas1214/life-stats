# 0008. Package the Python server with PyInstaller

- **Status:** Superseded by [0014](0014-retire-the-python-server.md)
- **Date:** 2026-12-02

## Context

Phase 2 ships Life Stats as a Windows app (0004): one installer, no terminal and no Python to install. Until
Phase 4 replaces the Python server, the app still runs `lifestats.py` inside it, so the server has to become
a program that runs on a Windows PC without Python. That needs a build-time tool, which is a new dependency.

Options considered:
- **PyInstaller**: the most used and best documented. It bundles the interpreter, the standard library and
  data files into one exe and needs no compiler. Downsides: one-file exes unpack themselves into a temporary
  folder at each start, and unsigned PyInstaller exes are sometimes flagged by virus scanners.
- **Nuitka**: compiles Python to C. It starts a little faster and is flagged less often, but needs a C
  compiler for every build, builds take minutes, and it is less common.
- **Python's embeddable zip + a small launcher**: no third-party tool, but we would maintain the launcher, the
  folder layout and the "no console window" handling ourselves.
- **cx_Freeze**: similar to PyInstaller, with a smaller community and no real one-file mode.

## Decision

We will build `lifestats-server.exe` with **PyInstaller**:
- `tools/lifestats-server.spec`: one file, no console window, `static/` and `config.example.json` inside,
  the current icon. No UPX compression.
- `tools/build_server.py` installs PyInstaller into `.venv-build/` from `tools/requirements-build.txt`,
  where every package is pinned **with its hash** (`pip install --require-hashes`), and builds with the
  Python 3.13 that runs it.
- It is **build-time only**. Running from source needs nothing beyond Python's standard library, as before.
  Nothing PyInstaller-specific enters `lifestats.py` except reading bundled files from `sys._MEIPASS`.
- `tools/smoke-server-exe.ps1` checks each build. It runs the exe with Python removed from PATH and every
  `PYTHON*` variable cleared, and confirms from the process's loaded modules that it uses its own bundled
  Python. CI runs it on a clean Windows runner.

This holds until Phase 4, when the data layer moves out of Python and this exe goes away.

## Consequences

- The app needs no Python. The exe is about 10 MB.
- Each start unpacks the exe into `%TEMP%\_MEI…` (about 1–2 s on this PC). A normal exit cleans it up; a
  killed process leaves the folder behind until Windows cleans the temp folder.
- The one-file exe runs as two processes (a small unpacker and the Python process). The server reports the
  Python process's id in its port file, and `--parent-pid` makes it stop when the app ends, so nothing is
  left running even when the app is killed.
- An unsigned PyInstaller exe can trigger a false virus warning. If that happens, we sign it, switch to the
  one-folder mode, or revisit Nuitka.
- PyInstaller and its dependencies must be updated by hand, with new hashes (see `requirements-build.txt`).
