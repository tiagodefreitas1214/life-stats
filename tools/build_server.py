#!/usr/bin/env python3
"""Build dist/lifestats-server.exe: the Life Stats server packaged with PyInstaller for the Windows app.

    py -3.13 tools/build_server.py                  build dist/lifestats-server.exe
    py -3.13 tools/build_server.py --copy-to DIR    also copy it into DIR as lifestats-server-<target>.exe,
                                                    the name Tauri expects for a sidecar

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


def run(cmd):
    print("> " + " ".join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], cwd=ROOT, check=True)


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
