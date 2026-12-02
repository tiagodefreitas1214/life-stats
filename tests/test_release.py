"""What a release relies on: one version, a changelog entry for it, one icon, and no way back to the old launcher.

Run with:  py -m unittest discover tests
"""
import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Release(unittest.TestCase):
    def test_the_changelog_describes_the_app_version(self):
        version = json.loads((ROOT / "desktop" / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))["version"]
        text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        released = re.findall(r"^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$", text, re.M)
        self.assertTrue(released, "CHANGELOG.md lists released versions as '## [x.y.z] - YYYY-MM-DD'")
        self.assertEqual(released[0], version, "the newest release in CHANGELOG.md is the app's version")
        self.assertIn("## [Unreleased]", text)
        self.assertIn(f"[{version}]: https://github.com/", text, "each version links to its release")

    def test_the_release_workflow_names_the_installer_without_spaces(self):
        text = (ROOT / ".github" / "workflows" / "release.yml").read_text(encoding="utf-8")
        self.assertIn('$name = "Life-Stats_${version}_x64-setup.exe"', text)
        self.assertIn('tags: ["v*"]', text)
        self.assertIn("contents: write  # this job only", text)

    def test_the_page_and_the_app_use_the_same_icon(self):
        page = (ROOT / "static" / "icon.ico").read_bytes()
        app = (ROOT / "desktop" / "src-tauri" / "icons" / "icon.ico").read_bytes()
        self.assertEqual(page, app, "draw both with tools/draw-icon.ps1")

    def test_the_old_launcher_is_gone(self):
        """make-shortcut.ps1 started the Python server on data/; the installed app replaces it (0.1.0)."""
        self.assertFalse((ROOT / "make-shortcut.ps1").exists())
        tracked = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
        for name in tracked:
            if name in ("CHANGELOG.md", "tests/test_release.py") or name.startswith("docs/adr/"):
                continue  # history may name it
            path = ROOT / name
            if path.suffix.lower() in (".png", ".ico", ".woff2", ".exe") or not path.is_file():
                continue
            found = "make-shortcut" in path.read_text(encoding="utf-8", errors="ignore")
            self.assertFalse(found, f"{name} still mentions make-shortcut")


if __name__ == "__main__":
    unittest.main()
