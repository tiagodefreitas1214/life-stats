#!/usr/bin/env python3
"""Bring a Life Stats config.json up to date with Phase 1 of the plan (issues #8, #9 and #10).

    py tools\\upgrade_config_phase1.py --config data\\config.json --dry-run    (show what would change)
    py tools\\upgrade_config_phase1.py --config data\\config.json              (change it)

What it changes, and nothing else:
- Mood scales (type "scale" in the mood category, with "min": 1) start at 0 instead; "step" stays as it is.
  Their hint says what 0 means: the worst possible day, or "none at all" on a scale where higher is worse
  (stress, and any key given with --higher-is-worse).
- Adds "anger" (four levels) and "sadness" (0 to 10 in steps of 0.25) after the last mood metric, if they
  aren't there yet. Both count from today ("since"), so earlier days are never listed as missing.

A real run first copies the config to backups/config-before-phase1-<date-time>.json next to it (the app never
prunes that name), then replaces the file in one step, keeping its key order and layout. Running it again
changes nothing. Only the config file and that backup are ever opened: the log (tracker.db) is not, so a 3
logged before stays a 3.
"""

import argparse
import difflib
import json
import os
import re
import shutil
import sys
from datetime import date, datetime
from pathlib import Path

CATEGORY = "mood"
HIGHER_IS_WORSE = ("stress",)  # scales where 0 is the best day, not the worst
WORST_DAY = "0 = the worst possible day"
NONE_AT_ALL = "0 = none at all"
ONE_TO_TEN = re.compile(r"\b1(\s*(?:to|-|–|—)\s*)10\b")  # "1 to 10", "1-10", "1–10" in a hint


def new_metrics(category, today):
    """The two metrics this step adds, in the order they are inserted."""
    return [
        {"key": "anger", "label": "Anger", "short": "Anger", "category": category, "type": "level",
         "levels": ["None", "Low", "Moderate", "High"], "emptyValue": 0, "stat": "count",
         # Like alcohol: Stats says "days per week" (not "days done"), and a level, which always has a value,
         # isn't counted in the "x / y done" line.
         "plainCount": True, "countsAsDone": False,
         "required": True, "since": today, "hint": "How angry did you feel today?"},
        # No emptyValue: a slider nobody touched stays "not rated", never 0.
        {"key": "sadness", "label": "Sadness", "short": "Sadness", "category": category, "type": "scale",
         "min": 0, "max": 10, "step": 0.25, "stat": "avg", "required": True, "since": today,
         "hint": "How sad did you feel today? · " + NONE_AT_ALL},
    ]


def is_number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def new_hint(hint, key, higher_is_worse):
    """The hint with "1 to 10" made "0 to 10" and what 0 means added at the end (once)."""
    meaning = NONE_AT_ALL if key in higher_is_worse else WORST_DAY
    hint = ONE_TO_TEN.sub(r"0\g<1>10", hint or "")
    if meaning in hint:
        return hint
    return f"{hint} · {meaning}" if hint else meaning


def upgrade(config, category, higher_is_worse, today):
    """Change `config` in place. Returns the list of changes, in plain words; empty when it was up to date."""
    metrics = config.get("metrics")
    if not isinstance(metrics, list):
        raise ValueError('this file has no "metrics" list, so it is not a Life Stats config')
    known = {c.get("key") for c in config.get("categories", []) if isinstance(c, dict)}
    in_category = [i for i, m in enumerate(metrics) if isinstance(m, dict) and m.get("category") == category]
    if category not in known and not in_category:
        raise ValueError(f'there is no category "{category}" in this config. Give your mood category with --category KEY')

    changes = []
    for m in metrics:
        if not (isinstance(m, dict) and m.get("category") == category and m.get("type") == "scale"):
            continue
        if not (is_number(m.get("min")) and m["min"] == 1):
            continue
        step = m.get("step")
        if is_number(step) and step > 0 and abs(1 / step - round(1 / step)) > 1e-9:
            changes.append(f'left {m.get("key")} at 1 to {m.get("max")}: its step of {step} doesn\'t fit 0, '
                           f'so values logged before would no longer be valid')
            continue
        m["min"] = 0  # the key keeps its place in the object
        hint = new_hint(m.get("hint"), m.get("key"), higher_is_worse)
        if hint != m.get("hint"):
            m["hint"] = hint
        changes.append(f'{m.get("key")}: now from 0 to {m.get("max")}; hint "{hint}"')

    have = {m.get("key") for m in metrics if isinstance(m, dict)}
    at = (in_category[-1] + 1) if in_category else len(metrics)
    for metric in new_metrics(category, today):
        if metric["key"] in have:
            changes.append(f'{metric["key"]} is already there and was left as it is')
            continue
        metrics.insert(at, metric)
        at += 1
        changes.append(f'added {metric["key"]} ({metric["type"]}), counted from {today}')
    return changes


def layout_of(text):
    """How the file is written, so it can be written back the same way."""
    newline = "\r\n" if "\r\n" in text else "\n"
    found = re.search(r"\n([ \t]+)\S", text)
    indent = found.group(1) if found else None
    if indent is not None and indent.strip(" ") == "":
        indent = len(indent)
    escaped = not any(ord(ch) > 127 for ch in text) and re.search(r"\\u[0-9a-fA-F]{4}", text) is not None
    return {"newline": newline, "indent": indent, "ensure_ascii": escaped, "final_newline": text.endswith(("\n", "\r"))}


def render(config, layout):
    text = json.dumps(config, indent=layout["indent"], ensure_ascii=layout["ensure_ascii"])
    if layout["final_newline"]:
        text += "\n"
    return text.replace("\n", layout["newline"])


def diff_lines(before, after, name):
    """A unified diff. Built by hand because difflib.unified_diff ignores frequent lines (such as
    `"max": 10,`) in files over 200 lines, and would then show unchanged lines as changed."""
    a, b = before.splitlines(), after.splitlines()
    out = [f"--- {name}", f"+++ {name} (upgraded)"]
    for group in difflib.SequenceMatcher(None, a, b, autojunk=False).get_grouped_opcodes(3):
        first, last = group[0], group[-1]
        out.append(f"@@ -{first[1] + 1},{last[2] - first[1]} +{first[3] + 1},{last[4] - first[3]} @@")
        for tag, i1, i2, j1, j2 in group:
            if tag == "equal":
                out += [" " + line for line in a[i1:i2]]
                continue
            out += ["-" + line for line in a[i1:i2]]
            out += ["+" + line for line in b[j1:j2]]
    return out


def backup_path(config_path, now):
    folder = config_path.parent / "backups"
    path = folder / f"config-before-phase1-{now:%Y-%m-%d-%H%M%S}.json"
    n = 1
    while path.exists():  # two runs in the same second never overwrite a backup
        n += 1
        path = folder / f"config-before-phase1-{now:%Y-%m-%d-%H%M%S}-{n}.json"
    return path


def main(argv=None, today=None, now=None):
    p = argparse.ArgumentParser(description="Bring a Life Stats config.json up to date with Phase 1 "
                                            "(mood scales from 0 to 10, anger and sadness).")
    p.add_argument("--config", required=True, help="the config.json to upgrade, e.g. data\\config.json")
    p.add_argument("--dry-run", action="store_true", help="show what would change and write nothing")
    p.add_argument("--category", default=CATEGORY, help=f"key of your mood category (default: {CATEGORY})")
    p.add_argument("--higher-is-worse", nargs="*", default=list(HIGHER_IS_WORSE), metavar="KEY",
                   help="mood scales where 0 is the best day; their hint says 0 = none at all (default: stress)")
    args = p.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):  # a console that can't show "·" or "–" gets an escape, not a crash
        sys.stdout.reconfigure(errors="backslashreplace")
    today = today or date.today().isoformat()
    path = Path(args.config)

    try:
        before = path.read_bytes().decode("utf-8")
    except FileNotFoundError:
        print(f"No file at {path}. Nothing was changed.", file=sys.stderr)
        return 1
    except (OSError, UnicodeDecodeError) as exc:
        print(f"Couldn't read {path}: {exc}. Nothing was changed.", file=sys.stderr)
        return 1
    try:
        config = json.loads(before)
        if not isinstance(config, dict):
            raise ValueError("the file holds no JSON object")
        layout = layout_of(before)
        tidy = render(config, layout)  # how the unchanged config looks when written back
        changes = upgrade(config, args.category, set(args.higher_is_worse), today)
    except ValueError as exc:  # json.JSONDecodeError is a ValueError
        print(f"{path} can't be upgraded: {exc}. Nothing was changed.", file=sys.stderr)
        return 1

    after = render(config, layout)
    if after == before:
        print(f"Nothing to change: {path} is already up to date.")
        for line in changes:
            print("  - " + line)
        return 0

    print(("Would change " if args.dry_run else "Changing ") + str(path) + ":")
    for line in changes:
        print("  - " + line)
    if args.dry_run:
        if tidy != before:
            print("\nNote: this file isn't laid out the way the app writes it, so the diff also shows layout changes.")
        print()
        print("\n".join(diff_lines(before, after, str(path))))
        print("\nDry run: nothing was written.")
        return 0

    backup = backup_path(path, now or datetime.now())
    backup.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, backup)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(after.encode("utf-8"))
    os.replace(tmp, path)  # the config is replaced whole, never left half-written
    print(f"\nBackup of the old config: {backup}")
    print(f"Updated: {path}. Reload Life Stats to see the change; no restart needed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
