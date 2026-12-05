"""Tests for tools/upgrade_config_phase1.py, always on temporary copies (never your data).

Run with:  py -m unittest discover tests
"""
import contextlib
import importlib.util
import io
import json
import sqlite3
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


up = load("upgrade_config_phase1", ROOT / "tools" / "upgrade_config_phase1.py")
ls = load("lifestats_for_upgrade_tests", ROOT / "lifestats.py")

TODAY = "2026-12-01"
NOW = datetime(2026, 12, 1, 21, 30, 5)

# A config shaped like one made before Phase 1: mood scales from 1, a body scale from 1 that must not change,
# and a metric from another category after the mood ones (the new metrics go before it).
OLD_CONFIG = {
    "startDate": "2026-01-01",
    "categories": [{"key": "body", "label": "Body"}, {"key": "mood", "label": "Ánimo"}, {"key": "home", "label": "Home"}],
    "metrics": [
        {"key": "diet", "label": "Diet", "category": "body", "type": "scale", "min": 1, "max": 10, "step": 0.25,
         "stat": "avg", "required": True, "hint": "Rate today from 1 to 10"},
        {"key": "satisfaction", "label": "Satisfaction", "short": "Satisf.", "category": "mood", "type": "scale",
         "min": 1, "max": 10, "step": 0.25, "stat": "avg", "required": True, "hint": "Rate it 1–10: how content were you?"},
        {"key": "happiness", "label": "Happiness", "category": "mood", "type": "scale", "min": 1, "max": 10,
         "step": 0.25, "stat": "avg", "required": True, "hint": "How much did you enjoy today?"},
        {"key": "stress", "label": "Stress", "category": "mood", "type": "scale", "min": 1, "max": 10,
         "step": 0.25, "stat": "avg", "required": True, "hint": "How stressed did you feel today?"},
        {"key": "energy", "label": "Energy", "category": "mood", "type": "scale", "min": 1, "max": 10, "stat": "avg"},
        {"key": "tidy", "label": "Tidied up", "category": "home", "type": "bool", "stat": "count"},
    ],
}


def snapshot(folder):
    """Every file under `folder` with its bytes, to prove what changed and what didn't."""
    return {str(p.relative_to(folder)): p.read_bytes() for p in sorted(folder.rglob("*")) if p.is_file()}


class UpgradeConfig(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.config = self.dir / "config.json"
        with contextlib.closing(sqlite3.connect(self.dir / "tracker.db")) as c, c:  # a log next to it, never to be touched
            c.execute("CREATE TABLE entries (day TEXT PRIMARY KEY, data TEXT NOT NULL)")
            c.execute("""INSERT INTO entries VALUES ('2026-11-30', '{"satisfaction": 3, "stress": 3.25}')""")

    def write(self, config=OLD_CONFIG, indent=2, newline="\n", ensure_ascii=False):
        text = json.dumps(config, indent=indent, ensure_ascii=ensure_ascii) + "\n"
        self.config.write_bytes(text.replace("\n", newline).encode("utf-8"))

    def run_script(self, *extra, now=NOW):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = up.main(["--config", str(self.config), *extra], today=TODAY, now=now)
        return code, out.getvalue() + err.getvalue()

    def upgraded(self):
        return json.loads(self.config.read_text(encoding="utf-8"))

    def backups(self):
        return sorted((self.dir / "backups").glob("config-before-phase1-*.json")) if (self.dir / "backups").exists() else []

    # ------------------------------------------------------------------ dry run, backup, idempotence

    def test_a_dry_run_writes_nothing(self):
        self.write()
        before = snapshot(self.dir)
        code, out = self.run_script("--dry-run")
        self.assertEqual(code, 0)
        self.assertEqual(snapshot(self.dir), before)
        self.assertIn("Dry run: nothing was written.", out)
        self.assertIn("added anger", out)
        self.assertIn('+      "key": "sadness",', out)  # the diff

    def test_the_dry_run_diff_shows_only_changed_lines_in_a_long_file(self):
        config = json.loads(json.dumps(OLD_CONFIG))
        config["metrics"][:0] = [{"key": f"extra{i}", "label": "Extra", "category": "body", "type": "scale",
                                  "min": 1, "max": 10, "stat": "avg"} for i in range(30)]  # well over 200 lines
        self.write(config)
        _, out = self.run_script("--dry-run")
        self.assertIn('-      "min": 1,', out)
        self.assertNotIn('-      "max": 10,', out)  # unchanged, so only ever a context line

    def test_a_real_run_backs_up_first_then_changes_only_what_it_should(self):
        self.write()
        original = self.config.read_bytes()
        db = (self.dir / "tracker.db").read_bytes()
        code, out = self.run_script()
        self.assertEqual(code, 0, out)

        self.assertEqual([b.name for b in self.backups()], ["config-before-phase1-2026-12-01-213005.json"])
        self.assertEqual(self.backups()[0].read_bytes(), original)
        self.assertEqual((self.dir / "tracker.db").read_bytes(), db)  # the log is never opened
        self.assertEqual(sorted(p.name for p in self.dir.iterdir()), ["backups", "config.json", "tracker.db"])  # no .tmp left

        new = self.upgraded()
        by_key = {m["key"]: m for m in new["metrics"]}
        self.assertEqual([m["key"] for m in new["metrics"]], ["diet", "satisfaction", "happiness", "stress", "energy", "anger", "sadness", "tidy"])
        self.assertEqual(by_key["diet"], OLD_CONFIG["metrics"][0])  # another category: unchanged
        self.assertEqual(by_key["tidy"], OLD_CONFIG["metrics"][5])
        self.assertEqual({k: v for k, v in new.items() if k != "metrics"}, {k: v for k, v in OLD_CONFIG.items() if k != "metrics"})

        sat = by_key["satisfaction"]
        self.assertEqual(list(sat), list(OLD_CONFIG["metrics"][1]))  # the keys keep their order
        self.assertEqual((sat["min"], sat["max"], sat["step"]), (0, 10, 0.25))
        self.assertEqual(sat["hint"], "Rate it 0–10: how content were you? · 0 = the worst possible day")
        self.assertEqual(by_key["happiness"]["hint"], "How much did you enjoy today? · 0 = the worst possible day")
        self.assertEqual(by_key["stress"]["hint"], "How stressed did you feel today? · 0 = none at all")
        self.assertEqual((by_key["energy"]["min"], by_key["energy"]["hint"]), (0, "0 = the worst possible day"))
        self.assertNotIn("step", by_key["energy"])

        self.assertEqual(by_key["anger"], {
            "key": "anger", "label": "Anger", "short": "Anger", "category": "mood", "type": "level",
            "levels": ["None", "Low", "Moderate", "High"], "emptyValue": 0, "stat": "count", "plainCount": True,
            "countsAsDone": False, "required": True, "since": TODAY, "hint": "How angry did you feel today?"})
        sad = by_key["sadness"]
        self.assertEqual((sad["type"], sad["min"], sad["max"], sad["step"], sad["stat"], sad["required"], sad["since"]),
                         ("scale", 0, 10, 0.25, "avg", True, TODAY))
        self.assertNotIn("emptyValue", sad)  # an unrated slider stays "not rated"
        self.assertIn("Backup of the old config", out)

    def test_an_upgraded_config_and_a_new_one_rate_mood_the_same_way(self):
        """A user who upgrades an old config and one who starts fresh must get the same anger levels and sadness
        scale, or their logs mean different things (the example once said "A little / A lot", the script "Poco")."""
        example = {m["key"]: m for m in json.loads((ROOT / "config.example.json").read_text(encoding="utf-8"))["metrics"]}
        for added in up.new_metrics("mood", TODAY):
            fresh = example[added["key"]]
            for field in ("type", "levels", "min", "max", "step", "emptyValue", "stat", "plainCount", "countsAsDone",
                          "required", "hint"):
                self.assertEqual(added.get(field), fresh.get(field), f'{added["key"]}.{field}')

    def test_a_second_run_changes_nothing(self):
        self.write()
        self.run_script()
        after_first = snapshot(self.dir)
        code, out = self.run_script(now=datetime(2026, 12, 2, 8, 0, 0))
        self.assertEqual(code, 0)
        self.assertIn("Nothing to change", out)
        self.assertEqual(snapshot(self.dir), after_first)
        self.assertEqual(len(self.backups()), 1)

    def test_the_layout_is_kept(self):
        self.write(indent=4, newline="\r\n")
        self.run_script()
        raw = self.config.read_bytes()
        self.assertNotIn(b"\n", raw.replace(b"\r\n", b""))  # only Windows line endings
        self.assertIn('\r\n    "categories": ['.encode(), raw)  # 4 spaces
        self.assertIn("Ánimo".encode("utf-8"), raw)  # written as is, not escaped
        self.assertTrue(raw.endswith(b"}\r\n"))

        self.write(ensure_ascii=True)
        self.run_script(now=datetime(2026, 12, 1, 22, 0, 0))
        self.assertIn(b"\\" + b"u00c1nimo", self.config.read_bytes())  # escaped, as the file was

    def test_two_runs_in_the_same_second_never_overwrite_a_backup(self):
        (self.dir / "backups").mkdir()
        (self.dir / "backups" / "config-before-phase1-2026-12-01-213005.json").write_text("older", encoding="utf-8")
        self.write()
        self.run_script()
        self.assertEqual([b.name for b in self.backups()], ["config-before-phase1-2026-12-01-213005-2.json",
                                                            "config-before-phase1-2026-12-01-213005.json"])
        self.assertEqual((self.dir / "backups" / "config-before-phase1-2026-12-01-213005.json").read_text(encoding="utf-8"), "older")

    # ------------------------------------------------------------------ values stay valid

    def test_old_values_still_pass_and_the_new_metrics_validate(self):
        self.write()
        self.run_script()
        metrics = self.upgraded()["metrics"]
        blank = {m["key"]: None for m in metrics}

        def clean(**values):
            return ls.clean_values({**blank, **values}, metrics, {})

        old = clean(satisfaction=1, happiness=3.25, stress=10, energy=3, diet=1)  # logged before the change
        self.assertEqual((old["satisfaction"], old["happiness"], old["stress"], old["energy"]), (1, 3.25, 10, 3))
        self.assertEqual(clean(satisfaction=0, happiness=0.75, energy=0)["happiness"], 0.75)
        for v in (0, 0.75, 10):
            self.assertEqual(clean(sadness=v)["sadness"], v)
        for v in range(4):
            self.assertEqual(clean(anger=v)["anger"], v)
        self.assertEqual(clean()["anger"], 0)  # a saved day without a choice records "No"
        self.assertIsNone(clean()["sadness"])  # never 0 unless rated
        for bad in ({"anger": 4}, {"anger": 1.5}, {"anger": True}, {"sadness": 10.25}, {"sadness": 0.1}, {"diet": 0}):
            with self.assertRaises(ValueError, msg=bad):
                clean(**bad)

    # ------------------------------------------------------------------ refusals

    def test_a_config_without_the_mood_category_is_left_alone(self):
        config = {"categories": [{"key": "body", "label": "Body"}], "metrics": [OLD_CONFIG["metrics"][0]]}
        self.write(config)
        before = snapshot(self.dir)
        code, out = self.run_script()
        self.assertEqual(code, 1)
        self.assertIn('no category "mood"', out)
        self.assertIn("Nothing was changed", out)
        self.assertEqual(snapshot(self.dir), before)

        code, _ = self.run_script("--category", "body")  # another key can be given
        self.assertEqual(code, 0)
        self.assertEqual(self.upgraded()["metrics"][0]["min"], 0)

    def test_broken_or_missing_files_are_reported(self):
        self.config.write_text('{"metrics": [', encoding="utf-8")
        before = snapshot(self.dir)
        code, out = self.run_script()
        self.assertEqual((code, snapshot(self.dir)), (1, before))
        self.assertIn("can't be upgraded", out)
        self.config.unlink()
        code, out = self.run_script()
        self.assertEqual(code, 1)
        self.assertIn("No file at", out)

    def test_a_step_that_doesnt_fit_zero_is_skipped(self):
        config = json.loads(json.dumps(OLD_CONFIG))
        config["metrics"][2]["step"] = 0.3  # happiness: 1, 1.3, 1.6 … would be off the grid from 0
        self.write(config)
        code, out = self.run_script()
        self.assertEqual(code, 0)
        self.assertIn("left happiness at 1 to 10", out)
        by_key = {m["key"]: m for m in self.upgraded()["metrics"]}
        self.assertEqual(by_key["happiness"], config["metrics"][2])
        self.assertEqual(by_key["satisfaction"]["min"], 0)

    def test_existing_anger_and_sadness_are_left_as_they_are(self):
        config = json.loads(json.dumps(OLD_CONFIG))
        mine = {"key": "anger", "label": "Ira", "category": "mood", "type": "level", "levels": ["No", "Sí"]}
        config["metrics"].insert(1, mine)
        self.write(config)
        self.run_script()
        metrics = self.upgraded()["metrics"]
        self.assertEqual([m for m in metrics if m["key"] == "anger"], [mine])
        self.assertEqual(sum(m["key"] == "sadness" for m in metrics), 1)

    def test_more_higher_is_worse_keys_can_be_given(self):
        self.write()
        self.run_script("--higher-is-worse", "stress", "happiness")
        by_key = {m["key"]: m for m in self.upgraded()["metrics"]}
        self.assertEqual(by_key["happiness"]["hint"], "How much did you enjoy today? · 0 = none at all")
        self.assertTrue(by_key["satisfaction"]["hint"].endswith("0 = the worst possible day"))


if __name__ == "__main__":
    unittest.main()
