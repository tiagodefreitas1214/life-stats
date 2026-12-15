// The reporter of `npm run perf` (playwright.perf.config.ts): it collects what e2e/perf.spec.ts measured (each test's
// "perf" attachment), prints one table and saves it as test-results/perf.json, to compare before and after a change.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export default class PerfReporter {
  rows = [];
  runs = 0;

  onBegin(config) {
    this.out = join(dirname(config.configFile), 'test-results', 'perf.json');
  }

  onTestEnd(test, result) {
    for (const a of result.attachments) {
      if (a.name !== 'perf' || !a.body) continue;
      const part = JSON.parse(a.body.toString('utf8'));
      this.runs = part.runs;
      this.rows.push(...part.rows);
    }
  }

  onEnd(result) {
    if (!this.rows.length) return;
    const table = [
      ['', '', 'ms', 'long tasks, ms'],
      ...this.rows.map((r) => [r.section, r.action, r.ms, r.longTasks ?? '–']),
    ];
    const widths = table[0].map((_, i) => Math.max(...table.map((row) => String(row[i]).length)));
    const line = (row) =>
      row.map((cell, i) => (i < 2 ? String(cell).padEnd(widths[i]) : String(cell).padStart(widths[i]))).join('  ');
    console.log(`\nMedians of ${this.runs} runs, five years of made-up days:\n`);
    for (const row of table) console.log('  ' + line(row));
    mkdirSync(dirname(this.out), { recursive: true });
    const saved = { date: new Date().toISOString(), status: result.status, runs: this.runs, rows: this.rows };
    writeFileSync(this.out, JSON.stringify(saved, null, 2) + '\n');
    console.log(`\nSaved in ${this.out}\n`);
  }

  printsToStdio() {
    return true;
  }
}
