"""The desktop app's sidecar: the server exe it starts, and the exe name the scripts look for. Deleted with them in
step 4.4b; the app's other config rules are in web/src/project.test.ts.
Run with:  py -m unittest discover tests
"""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TAURI = ROOT / "desktop" / "src-tauri"


def tauri_conf():
    return json.loads((TAURI / "tauri.conf.json").read_text(encoding="utf-8"))


class DesktopConfig(unittest.TestCase):
    def test_the_sidecar_is_the_server_exe_that_build_server_makes(self):
        self.assertEqual(tauri_conf()["bundle"]["externalBin"], ["binaries/lifestats-server"])
        build = (ROOT / "tools" / "build_server.py").read_text(encoding="utf-8")
        self.assertIn('f"lifestats-server-{target_triple()}.exe"', build)  # the name Tauri looks for
        sidecar = (TAURI / "src" / "sidecar.rs").read_text(encoding="utf-8")
        self.assertIn('pub const SERVER_EXE: &str = "lifestats-server.exe";', sidecar)  # next to the app

    def test_the_installed_exe_keeps_the_name_the_scripts_look_for(self):
        self.assertEqual(tauri_conf()["mainBinaryName"], "life-stats")  # tools/smoke-desktop.ps1, tools/test-installer.ps1


if __name__ == "__main__":
    unittest.main()
