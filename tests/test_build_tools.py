"""Tests for the build tools that need no build: names, pins and the PyInstaller spec.

The exe itself is checked by tools/smoke-server-exe.ps1 (locally and in CI).  Run with:  py -m unittest discover tests
"""
import importlib.util
import os
import re
import tempfile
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


class Page(unittest.TestCase):
    def setUp(self):
        self.web = Path(tempfile.mkdtemp())
        (self.web / "package-lock.json").write_text("{}")

    def installed(self, age):
        (self.web / "node_modules").mkdir()
        marker = self.web / "node_modules" / ".package-lock.json"
        marker.write_text("{}")
        lock = (self.web / "package-lock.json").stat().st_mtime
        os.utime(marker, (lock + age, lock + age))

    def test_npm_ci_runs_on_a_fresh_clone(self):
        self.assertTrue(build.needs_npm_ci(self.web))

    def test_npm_ci_runs_again_after_the_lockfile_changes(self):
        self.installed(age=-60)
        self.assertTrue(build.needs_npm_ci(self.web))

    def test_an_up_to_date_install_is_kept(self):
        self.installed(age=60)
        self.assertFalse(build.needs_npm_ci(self.web))

    def test_without_npm_the_build_stops_with_a_hint(self):
        with mock.patch.object(build.shutil, "which", return_value=None), self.assertRaises(SystemExit) as stop:
            build.build_page()
        self.assertIn("Node.js", str(stop.exception))

    def test_the_page_is_built_before_the_exe(self):
        """An exe built from an old web/dist/ would ship an old page, so main() always builds it first."""
        order = []
        with mock.patch.object(build, "build_page", lambda: order.append("page")), \
                mock.patch.object(build, "ensure_tools", lambda: order.append("tools")), \
                mock.patch.object(build, "run", lambda *a, **k: order.append("pyinstaller")), \
                mock.patch.object(build.os, "name", "nt"), \
                mock.patch.object(build, "EXE", mock.Mock(stat=lambda: mock.Mock(st_size=1e7))):
            build.main([])
        self.assertEqual(order, ["page", "tools", "pyinstaller"])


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
        self.assertIn('(str(ROOT / "web" / "dist"), "static")', text)  # the built page, never web/src
        self.assertIn('(str(ROOT / "config.example.json"), ".")', text)
        self.assertIn("console=False", text)
        self.assertNotIn('"data"', text, "the spec must never pick up the data folder")

    def test_the_tauri_cli_is_pinned_to_one_2_x_version_and_the_lockfile_agrees(self):
        """The desktop app's build tool comes from desktop/package.json, never a global install (ADR 0004)."""
        import json
        package = json.loads((ROOT / "desktop" / "package.json").read_text(encoding="utf-8"))
        version = package["devDependencies"]["@tauri-apps/cli"]
        self.assertRegex(version, r"^2\.\d+\.\d+$", "pin one exact Tauri 2 version, with no ^ or ~")
        lock = json.loads((ROOT / "desktop" / "package-lock.json").read_text(encoding="utf-8"))
        self.assertEqual(lock["packages"]["node_modules/@tauri-apps/cli"]["version"], version)

    def test_the_page_tools_are_pinned_and_the_lockfile_agrees(self):
        """Every package the page is built or checked with has one exact version, explained in ADR 0010."""
        import json
        package = json.loads((ROOT / "web" / "package.json").read_text(encoding="utf-8"))
        lock = json.loads((ROOT / "web" / "package-lock.json").read_text(encoding="utf-8"))
        adr = (ROOT / "docs" / "adr" / "0010-frontend-toolchain.md").read_text(encoding="utf-8")
        wanted = {**package.get("dependencies", {}), **package.get("devDependencies", {})}
        self.assertTrue(wanted)
        for name, version in wanted.items():
            self.assertRegex(version, r"^\d+\.\d+\.\d+$", f"{name}: pin one exact version, with no ^ or ~")
            self.assertEqual(lock["packages"][f"node_modules/{name}"]["version"], version, name)
            self.assertIn(f"`{name}` | {version}", adr, f"{name} {version} needs its line in ADR 0010")


if __name__ == "__main__":
    unittest.main()
