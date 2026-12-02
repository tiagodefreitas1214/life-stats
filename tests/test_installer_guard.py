"""tools/test-installer.ps1 must refuse to run anywhere near real data, before it installs anything.

Only its guards run here (-CheckOnly); the install test itself installs the app and is run by hand or in the
release workflow.  Run with:  py -m unittest discover tests
"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "tools" / "test-installer.ps1"


def guard(*args):
    """Runs the script's checks only; returns (exit code, output)."""
    out = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(SCRIPT), "-CheckOnly", *args],
                         capture_output=True, text=True, timeout=120)
    return out.returncode, out.stdout + out.stderr


@unittest.skipUnless(sys.platform == "win32", "the installer is for Windows")
class InstallTestGuard(unittest.TestCase):
    def test_a_folder_that_already_holds_a_log_is_refused(self):
        folder = Path(tempfile.mkdtemp(prefix="life-stats-guard-"))
        (folder / "tracker.db").write_bytes(b"")
        code, out = guard("-DataDir", str(folder))
        self.assertEqual(code, 2, out)
        self.assertIn("already holds a tracker.db", out)

    def test_the_folders_where_real_logs_live_are_refused(self):
        appdata = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        for folder in (Path(appdata) / "LifeStats", ROOT / "data"):
            code, out = guard("-DataDir", str(folder))
            self.assertEqual(code, 2, out)
            self.assertIn("where a real log lives", out)


if __name__ == "__main__":
    unittest.main()
