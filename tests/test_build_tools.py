"""Tests for the build tools that need no build: names, pins and the PyInstaller spec.

The exe itself is checked by tools/smoke-server-exe.ps1 (locally and in CI).  Run with:  py -m unittest discover tests
"""
import importlib.util
import os
import re
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("build_server", ROOT / "tools" / "build_server.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


class SidecarName(unittest.TestCase):
    def test_tauri_target_wins(self):
        with mock.patch.dict(os.environ, {"TAURI_ENV_TARGET_TRIPLE": "aarch64-pc-windows-msvc"}):
            self.assertEqual(build.target_triple(), "aarch64-pc-windows-msvc")

    def test_the_machine_gives_the_target_otherwise(self):
        env = {k: v for k, v in os.environ.items() if k != "TAURI_ENV_TARGET_TRIPLE"}
        with mock.patch.dict(os.environ, env, clear=True):
            with mock.patch.object(build.platform, "machine", return_value="AMD64"):
                self.assertEqual(build.target_triple(), "x86_64-pc-windows-msvc")
            with mock.patch.object(build.platform, "machine", return_value="mips"), self.assertRaises(SystemExit):
                build.target_triple()


class Pins(unittest.TestCase):
    def test_every_build_requirement_is_pinned_with_a_hash(self):
        text = (ROOT / "tools" / "requirements-build.txt").read_text(encoding="utf-8")
        entries = re.findall(r"^([A-Za-z0-9_.-]+)(\S*) \\\n\s+--hash=sha256:([0-9a-f]{64})$", text, re.M)
        names = [name for name, _, _ in entries]
        self.assertIn("pyinstaller", names)
        for name, version, _ in entries:
            self.assertRegex(version, r"^==\d", f"{name} must be pinned to one version")
        lines = [line for line in text.splitlines() if line and not line.startswith(("#", " "))]
        self.assertEqual(len(lines), len(entries), "every requirement needs a pinned version and a hash")

    def test_the_spec_bundles_the_page_and_the_example_config_without_a_console(self):
        text = (ROOT / "tools" / "lifestats-server.spec").read_text(encoding="utf-8")
        self.assertIn('(str(ROOT / "static"), "static")', text)
        self.assertIn('(str(ROOT / "config.example.json"), ".")', text)
        self.assertIn("console=False", text)
        self.assertNotIn('"data"', text, "the spec must never pick up the data folder")


if __name__ == "__main__":
    unittest.main()
