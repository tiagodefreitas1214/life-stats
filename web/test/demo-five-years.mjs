// Vitest global setup: five years of the demo's made-up days, made for a fixed day so they are the same on every run,
// for the records test that pins what every metric shows (src/records/pinned.test.ts). demo.py's own generator writes
// them into a temporary folder that is deleted at once; this reads back the config and the days. Your own data
// folder is never read. The test reads them with inject('demoFiveYears').
import { spawnSync } from 'node:child_process';
import { ROOT } from './server.mjs';

/** The demo's last day: the records are pinned as they stand on it. */
export const DEMO_TODAY = '2026-12-15';

const PYTHON = process.env.LIFESTATS_PYTHON || (process.platform === 'win32' ? 'py' : 'python3');
const SCRIPT = `
import json, sqlite3, sys, tempfile
from contextlib import closing
from datetime import date
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import demo, lifestats
demo.DAYS = 1825
with tempfile.TemporaryDirectory(prefix="life-stats-five-years-") as folder:
    folder = Path(folder)
    with closing(sqlite3.connect(folder / "tracker.db")) as conn, conn:
        conn.executescript(lifestats.SCHEMA)
    demo.seed(folder, lifestats.EXAMPLE_CONFIG, today=date.fromisoformat(sys.argv[2]))
    config = json.loads((folder / "config.json").read_text(encoding="utf-8"))
    with closing(sqlite3.connect(folder / "tracker.db")) as conn:
        entries = [{"day": day, "values": json.loads(data)} for day, data in conn.execute("SELECT day, data FROM entries ORDER BY day")]
sys.stdout.write(json.dumps({"today": sys.argv[2], "config": config, "entries": entries}))
`;

export default function setup({ provide }) {
  const run = spawnSync(PYTHON, ['-c', SCRIPT, ROOT, DEMO_TODAY], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.error) throw new Error(`can't start ${PYTHON} for the five-year demo: ${run.error.message}`);
  if (run.status !== 0) throw new Error('the five-year demo could not be made:\n' + run.stderr);
  provide('demoFiveYears', JSON.parse(run.stdout));
}
