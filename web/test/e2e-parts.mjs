// The end-to-end tests run in parts on GitHub, each on a machine of its own (.github/workflows/ci.yml). This makes sure
// that, together, the parts ran every test, once.
//
// As a Playwright reporter it writes what one part ran, and with `--list`, which runs nothing, every test there is:
//   npx playwright test --list --reporter=./test/e2e-parts.mjs     -> test-results/parts/every.json
//   npx playwright test --shard=1/6 --add-reporter=...             -> test-results/parts/ran.json
// Run by Node on the folder with what every part wrote, it adds them up, and fails unless nothing is missing:
//   node test/e2e-parts.mjs <folder>
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** What is wrong with the parts, in words; nothing when, together, they passed every test once. */
export function whatIsMissing(parts) {
  if (!parts.length) return ['No part said what it ran.'];
  const problems = [];
  const every = parts[0].every;
  if (!every.length) problems.push('The list of every test is empty.');
  for (const part of parts) {
    if (JSON.stringify([...part.every].sort()) !== JSON.stringify([...every].sort())) {
      problems.push(`${part.name} knows another list of tests than ${parts[0].name}.`);
    }
    if (!part.passed.length) problems.push(`${part.name} ran nothing.`);
  }
  const times = new Map(every.map((test) => [test, 0]));
  for (const test of parts.flatMap((part) => part.passed)) times.set(test, (times.get(test) ?? 0) + 1);
  for (const [test, n] of times) {
    if (n === 0) problems.push(`Not passed in any part: ${test}`);
    if (n > 1) problems.push(`Run in ${n} parts: ${test}`);
  }
  return problems;
}

export default class PartReporter {
  every = [];
  passed = [];

  onBegin(config, suite) {
    this.out = join(dirname(config.configFile), 'test-results', 'parts');
    this.every = suite.allTests().map(nameOf);
  }

  onTestEnd(test, result) {
    if (result.status === 'passed' && test.expectedStatus === 'passed') this.passed.push(nameOf(test));
  }

  onEnd() {
    mkdirSync(this.out, { recursive: true });
    const listing = process.argv.includes('--list');
    const saved = listing ? this.every : [...new Set(this.passed)];
    writeFileSync(join(this.out, listing ? 'every.json' : 'ran.json'), JSON.stringify(saved, null, 1) + '\n');
  }

  printsToStdio() {
    return false;
  }
}

/** A test by its project, its file and its titles: the same on every machine. */
const nameOf = (test) => test.titlePath().filter(Boolean).join(' › ');

if (basename(process.argv[1] ?? '') === 'e2e-parts.mjs') {
  const folder = process.argv[2];
  const read = (part, file) => JSON.parse(readFileSync(join(folder, part, file), 'utf8'));
  const parts = readdirSync(folder).map((name) => ({
    name,
    every: read(name, 'every.json'),
    passed: read(name, 'ran.json'),
  }));
  for (const { name, passed } of parts) console.log(`${String(passed.length).padStart(4)}  ${name}`);
  const problems = whatIsMissing(parts);
  const sum = parts.reduce((n, part) => n + part.passed.length, 0);
  console.log(`${String(sum).padStart(4)}  passed in all, of ${parts[0]?.every.length ?? 0}`);
  for (const problem of problems) console.log(`::error::${problem}`);
  process.exitCode = problems.length ? 1 : 0;
}
