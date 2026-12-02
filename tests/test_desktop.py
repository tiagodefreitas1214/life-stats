"""The desktop app's configuration, checked without building it (ADR 0009).

The app itself is tested by `cargo test` in desktop/src-tauri and by tools/smoke-desktop.ps1.
Run with:  py -m unittest discover tests
"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TAURI = ROOT / "desktop" / "src-tauri"


def tauri_conf():
    return json.loads((TAURI / "tauri.conf.json").read_text(encoding="utf-8"))


def cargo_dependencies():
    """(name, version) for every dependency in Cargo.toml's [dependencies] and [build-dependencies]."""
    deps, section = [], None
    for line in (TAURI / "Cargo.toml").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith("["):
            section = line
            continue
        if section in ("[dependencies]", "[build-dependencies]") and line and not line.startswith("#"):
            m = re.match(r'^([\w-]+)\s*=\s*(?:"([^"]*)"|\{.*?\bversion\s*=\s*"([^"]*)")', line)
            if not m:
                raise AssertionError(f"can't read this dependency line: {line}")
            deps.append((m.group(1), m.group(2) or m.group(3)))
    return deps


class DesktopConfig(unittest.TestCase):
    def test_the_sidecar_is_the_server_exe_that_build_server_makes(self):
        self.assertEqual(tauri_conf()["bundle"]["externalBin"], ["binaries/lifestats-server"])
        build = (ROOT / "tools" / "build_server.py").read_text(encoding="utf-8")
        self.assertIn('f"lifestats-server-{target_triple()}.exe"', build)  # the name Tauri looks for
        sidecar = (TAURI / "src" / "sidecar.rs").read_text(encoding="utf-8")
        self.assertIn('pub const SERVER_EXE: &str = "lifestats-server.exe";', sidecar)  # next to the app

    def test_the_identifier_is_a_reverse_domain_and_never_the_data_folder(self):
        """The uninstaller's "delete app data" box removes %APPDATA%\\<identifier>: it must never be LifeStats."""
        identifier = tauri_conf()["identifier"]
        self.assertRegex(identifier, r"^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){2,}$")
        self.assertNotIn(identifier.lower().replace("-", "").replace(" ", ""), {"lifestats"})

    def test_the_window_has_the_app_name(self):
        self.assertEqual(tauri_conf()["productName"], "Life Stats")

    def test_every_rust_dependency_is_pinned_to_one_version(self):
        deps = cargo_dependencies()
        self.assertIn("tauri", [name for name, _ in deps])
        for name, version in deps:
            self.assertRegex(version or "", r"^=\d+\.\d+\.\d+$", f"{name} must be pinned with =x.y.z")
        self.assertTrue((TAURI / "Cargo.lock").is_file(), "Cargo.lock is committed")

    def test_the_tauri_crate_and_cli_move_together(self):
        tauri = dict(cargo_dependencies())["tauri"].lstrip("=")
        package = json.loads((ROOT / "desktop" / "package.json").read_text(encoding="utf-8"))
        cli = package["devDependencies"]["@tauri-apps/cli"]
        self.assertEqual(tauri.split(".")[:2], cli.split(".")[:2], "same minor version for the crate and the CLI")

    def test_one_version_everywhere(self):
        conf = tauri_conf()["version"]
        cargo = re.search(r'^version\s*=\s*"([^"]+)"', (TAURI / "Cargo.toml").read_text(encoding="utf-8"), re.M).group(1)
        npm = json.loads((ROOT / "desktop" / "package.json").read_text(encoding="utf-8"))["version"]
        self.assertRegex(conf, r"^\d+\.\d+\.\d+$")
        self.assertEqual((cargo, npm), (conf, conf), "tauri.conf.json, Cargo.toml and package.json give the same version")

    def test_the_installer_is_nsis_for_the_current_user(self):
        """Per user, as chosen for Phase 2: no admin prompt, the app goes into the user's profile."""
        bundle = tauri_conf()["bundle"]
        self.assertTrue(bundle["active"])
        self.assertEqual(bundle["targets"], ["nsis"])
        nsis = bundle["windows"]["nsis"]
        self.assertEqual(nsis["installMode"], "currentUser")
        self.assertNotIn("template", nsis, "Tauri's own installer script, so updates of Tauri bring its fixes")
        self.assertNotIn("installerHooks", nsis, "nothing extra runs at install or uninstall")

    def test_the_installed_exe_keeps_the_name_the_scripts_look_for(self):
        self.assertEqual(tauri_conf()["mainBinaryName"], "life-stats")  # tools/smoke-desktop.ps1, tools/test-installer.ps1

    def test_the_app_pages_load_no_script_from_elsewhere(self):
        csp = tauri_conf()["app"]["security"]["csp"]
        self.assertIn("default-src 'self'", csp)
        for page in (ROOT / "desktop" / "src").glob("*.html"):
            text = page.read_text(encoding="utf-8")
            self.assertNotRegex(text, r"<script>(?!</script>)", f"{page.name}: inline scripts break the CSP")
            self.assertNotIn("http", re.sub(r'href="[^"]*\.css"', "", text).replace("http-equiv", ""), page.name)


if __name__ == "__main__":
    unittest.main()
