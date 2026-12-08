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

    def test_every_version_file_gives_the_app_version(self):
        """The installer, the page and their lockfiles carry one version: tauri.conf.json's."""
        version = json.loads((ROOT / "desktop" / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))["version"]
        read = lambda *parts: ROOT.joinpath(*parts).read_text(encoding="utf-8")  # newlines as \n, also from CRLF
        cargo = re.search(r'^version\s*=\s*"([^"]+)"', read("desktop", "src-tauri", "Cargo.toml"), re.M).group(1)
        locked = re.search(r'name = "life-stats"\nversion = "([^"]+)"', read("desktop", "src-tauri", "Cargo.lock"))
        found = {"Cargo.toml": cargo, "Cargo.lock": locked.group(1) if locked else None}
        for folder in ("desktop", "web"):
            found[f"{folder}/package.json"] = json.loads(read(folder, "package.json"))["version"]
            lock = json.loads(read(folder, "package-lock.json"))
            found[f"{folder}/package-lock.json"] = lock["version"]
            found[f"{folder}/package-lock.json (packages)"] = lock["packages"][""]["version"]
        self.assertEqual(found, {name: version for name in found})

    def test_the_release_workflow_names_the_installer_without_spaces(self):
        text = (ROOT / ".github" / "workflows" / "release.yml").read_text(encoding="utf-8")
        self.assertIn('$name = "Life-Stats_${version}_x64-setup.exe"', text)
        self.assertIn('tags: ["v*"]', text)
        self.assertIn("contents: write  # this job only", text)

    def test_the_workflows_use_actions_that_run_on_node_24(self):
        """GitHub is retiring Node 20 for actions. These are the first major versions of each action we use that
        run on Node 24 (actions/cache v5, upload-artifact v6, download-artifact v7), so a copied old snippet
        can't bring Node 20 back."""
        first_on_node_24 = {"actions/checkout": 5, "actions/setup-python": 6, "actions/setup-node": 5,
                            "actions/cache": 5, "actions/upload-artifact": 6, "actions/download-artifact": 7}
        found = 0
        for workflow in sorted((ROOT / ".github" / "workflows").glob("*.yml")):
            for action, major in re.findall(r"uses:\s*(actions/[\w-]+)@v(\d+)", workflow.read_text(encoding="utf-8")):
                found += 1
                self.assertIn(action, first_on_node_24, f"{workflow.name}: check which version of {action} runs on Node 24")
                self.assertGreaterEqual(int(major), first_on_node_24[action], f"{workflow.name}: {action}@v{major} runs on Node 20")
        self.assertGreater(found, 0)

    def test_the_page_and_the_app_use_the_same_icon(self):
        page = (ROOT / "web" / "public" / "icon.ico").read_bytes()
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
