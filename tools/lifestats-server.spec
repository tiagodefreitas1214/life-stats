# PyInstaller spec for lifestats-server.exe: the Life Stats server, packaged for the Windows app (ADR 0008).
#
# Build it with:   py -3.13 tools\build_server.py
# (not with a PyInstaller of your own: the script installs the pinned version into .venv-build\ first)
#
# One file, no console window. The built page (web\dist\, as static\) and config.example.json travel inside the
# exe and are unpacked next to the code at each start (lifestats.py finds them through sys._MEIPASS). The data never goes in here: the
# packaged server keeps it in %APPDATA%\LifeStats.
from pathlib import Path

ROOT = Path(SPECPATH).parent  # SPECPATH is this file's folder, tools\

a = Analysis(
    [str(ROOT / "lifestats.py")],
    pathex=[str(ROOT)],
    datas=[
        (str(ROOT / "web" / "dist"), "static"),
        (str(ROOT / "config.example.json"), "."),
    ],
    hiddenimports=["demo"],  # imported only with --demo, which the smoke test uses
    excludes=["tkinter", "_tkinter", "unittest", "pydoc_data"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="lifestats-server",
    console=False,  # started by the app, never in a terminal window
    icon=str(ROOT / "web" / "public" / "icon.ico"),
    upx=False,  # compressed exes are flagged by virus scanners more often
    debug=False,
    strip=False,
)
