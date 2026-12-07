#!/usr/bin/env python3
"""Build dist/lifestats-server.exe: the Life Stats server packaged with PyInstaller for the Windows app.

    py -3.13 tools/build_server.py                  build the page, then dist/lifestats-server.exe
    py -3.13 tools/build_server.py --copy-to DIR    also copy it into DIR as lifestats-server-<target>.exe,
                                                    the name Tauri expects for a sidecar

The page is built first (npm in web/, ADR 0010), every time, so the exe can never carry an old page. That needs
Node.js; `npm ci` runs only when web/node_modules/ is missing or older than web/package-lock.json.

PyInstaller is a build-time tool only (ADR 0008). It is installed into .venv-build/ from
tools/requirements-build.txt, pinned with hashes, and is never needed to run Life Stats from source. The exe
bundles the Python that runs this script, so use the Python the requirements were pinned for (3.13).
"""

import argparse
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENV = ROOT / ".venv-build"
REQUIREMENTS = ROOT / "tools" / "requirements-build.txt"
SPEC = ROOT / "tools" / "lifestats-server.spec"
EXE = ROOT / "dist" / "lifestats-server.exe"
WEB = ROOT / "web"
TRIPLES = {"AMD64": "x86_64-pc-windows-msvc", "ARM64": "aarch64-pc-windows-msvc"}


def venv_python():
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def ensure_tools():
    """Create .venv-build/ and install the pinned PyInstaller, unless it already holds exactly that list."""
    wanted = hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()
    stamp = VENV / "requirements.sha256"
    if stamp.exists() and stamp.read_text(encoding="utf-8").strip() == wanted and venv_python().exists():
        return
    if VENV.exists():
        shutil.rmtree(VENV)  # a stale or half-made venv is rebuilt from scratch
    print(f"Creating {VENV.name} with Python {platform.python_version()}...")
    venv.create(VENV, with_pip=True)
    run([venv_python(), "-m", "pip", "install", "--quiet", "--disable-pip-version-check",
         "--require-hashes", "--only-binary", ":all:", "-r", REQUIREMENTS])
    stamp.write_text(wanted + "\n", encoding="utf-8")


def run(cmd, cwd=ROOT):
    print("> " + " ".join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], cwd=cwd, check=True)


def needs_npm_ci(web=WEB):
    """Whether web/node_modules/ has to be (re)installed: missing, or installed from an older lockfile."""
    installed = web / "node_modules" / ".package-lock.json"  # npm writes it on every install
    return not installed.exists() or installed.stat().st_mtime < (web / "package-lock.json").stat().st_mtime


def build_page():
    """Build web/ into web/dist/, the page the exe carries."""
    npm = shutil.which("npm")
    if not npm:
        sys.exit("The page is built with Node.js, and npm was not found. Install Node.js 22 or newer (see "
                 "docs/dev-setup.md), open a new terminal and run this again.")
    if needs_npm_ci():
        run([npm, "ci"], cwd=WEB)
    run([npm, "run", "build"], cwd=WEB)
    if not (WEB / "dist" / "index.html").exists():
        sys.exit("npm run build finished without web/dist/index.html; see its output above.")


def target_triple():
    """The Rust target the app is built for. Tauri sets TAURI_ENV_TARGET_TRIPLE when it runs this script."""
    triple = os.environ.get("TAURI_ENV_TARGET_TRIPLE")
    if triple:
        return triple
    try:
        return TRIPLES[platform.machine().upper()]
    except KeyError:
        sys.exit(f"Don't know the Rust target for a {platform.machine()} machine; set TAURI_ENV_TARGET_TRIPLE.")


def main(argv=None):
    p = argparse.ArgumentParser(description="Build dist/lifestats-server.exe with the pinned PyInstaller.")
    p.add_argument("--copy-to", metavar="DIR", help="also copy the exe into DIR under its Tauri sidecar name")
    args = p.parse_args(argv)
    if os.name != "nt":
        sys.exit("lifestats-server.exe is built on Windows.")

    build_page()
    ensure_tools()
    run([venv_python(), "-m", "PyInstaller", "--noconfirm", "--clean",
         "--distpath", ROOT / "dist", "--workpath", ROOT / "build", SPEC])
    print(f"Built {EXE} ({EXE.stat().st_size / 1e6:.1f} MB)")

    if args.copy_to:
        target = Path(args.copy_to).resolve() / f"lifestats-server-{target_triple()}.exe"
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(EXE, target)
        print(f"Copied to {target}")


if __name__ == "__main__":
    main()
