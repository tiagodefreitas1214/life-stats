// `npm run check:quick`: what a change needs before a push, in a fraction of `npm run check`. It looks at all that
// differs from origin/main (the branch's commits, what isn't committed, and new files git doesn't follow yet) and runs
// the types of the whole page, lint and formatting of the changed files, the tests the change reaches, and always the
// few tests that read files as text, which no import leads to. It prints only what failed, and the totals.
//
// It never passes without having looked: when git can't say what changed, when nothing did, or when no test ran, it
// fails and says so. A change that reaches more than FEW test files runs only the tests beside it. GitHub runs every
// test before a merge, so what isn't run here isn't lost, only later.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** How many test files a change may reach and still have all of them run here. */
export const FEW = 40;

/**
 * Everything that differs from origin/main, as paths from the repository's root, and which of them are gone. `git` runs
 * one git command and gives what it printed, or throws.
 */
export function changedFiles(git) {
  const ask = (...args) => {
    try {
      return git(args);
    } catch (e) {
      const why = String(e.stderr || e.message || e).trim();
      throw new Error(
        `Git can't say what changed since origin/main, so nothing was checked.\n  git ${args.join(' ')}\n  ${why}\n` +
          'If origin/main is missing, get it with: git fetch origin main',
        { cause: e },
      );
    }
  };
  const names = (text) => text.split('\0').filter(Boolean);
  // Where the branch left main: what main got since then is not this change.
  const base = ask('merge-base', 'origin/main', 'HEAD').trim();
  if (!base) throw new Error('This branch has no commit in common with origin/main, so nothing was checked.');
  const differs = ['diff', '--name-only', '-z', '--no-renames'];
  const known = names(ask(...differs, base));
  const gone = names(ask(...differs, '--diff-filter=D', base));
  const untracked = names(ask('ls-files', '--others', '--exclude-standard', '-z'));
  const changed = [...new Set([...known, ...untracked])].sort();
  if (!changed.length) throw new Error('Nothing differs from origin/main, so nothing was checked.');
  return { changed, gone, untracked };
}

const isTest = (path) => /\.test\.tsx?$/.test(path);
const folder = (path) => path.slice(0, path.lastIndexOf('/') + 1);

/** The tests beside a changed file: the ones named after it, or every one of its folder when it has none. */
function beside(path, all) {
  if (isTest(path)) return all.filter((t) => t === path);
  const stem = path.replace(/\.[^./]+$/, '');
  const own = all.filter((t) => t.startsWith(stem + '.'));
  return own.length ? own : all.filter((t) => folder(t) === folder(path));
}

/** Which test files to run. `related` are the ones the change reaches, `readers` the ones that read files as text. */
export function testsToRun({ changed, related, readers, all }) {
  const tooMany = related.length > FEW;
  const reached = tooMany ? changed.flatMap((path) => beside(path, all)) : related;
  return { tests: [...new Set([...reached, ...readers])].sort(), reached: new Set(reached).size, tooMany };
}

/** Whether a test reads files as text, itself or through testing/styles.ts: a change of what it reads is in no import the
    test follows. */
export const readsText = (source) => /\?raw|\?inline|import\.meta\.glob|testing\/styles'/.test(source);

const seconds = (from) => ((performance.now() - from) / 1000).toFixed(0) + ' s';

/** One tool, run as its own process: its name, whether it passed, and all it printed. */
function tool(name, what, bin, args) {
  const from = performance.now();
  return new Promise((done) => {
    const child = spawn(process.execPath, [bin, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (out += chunk));
    child.on('error', (e) => done({ name, what, ok: false, out: String(e), time: seconds(from) }));
    child.on('close', (code) => done({ name, what, ok: code === 0, out, time: seconds(from) }));
  });
}

/** Types, lint and formatting, side by side. A change of a tool's own settings has it look at every file. */
function tools(files) {
  const has = (...names) => names.some((name) => files.includes(name));
  const installed = has('package.json', 'package-lock.json');
  const code = files.filter((f) => /\.(m?js|tsx?)$/.test(f));
  const all = (n) => `${n} changed file${n === 1 ? '' : 's'}`;
  const everyLint = installed || has('eslint.config.js');
  const everyFormat = installed || has('.prettierrc.json', '.prettierignore');
  const runs = [tool('types', 'the whole page', 'node_modules/typescript/bin/tsc', ['--noEmit'])];
  if (everyLint || code.length) {
    const args = everyLint ? ['.'] : ['--no-warn-ignored', ...code];
    runs.push(tool('lint', everyLint ? 'every file' : all(code.length), 'node_modules/eslint/bin/eslint.js', args));
  }
  if (everyFormat || files.length) {
    const args = everyFormat ? ['.'] : ['--ignore-unknown', ...files];
    const what = everyFormat ? 'every file' : all(files.length);
    runs.push(tool('formatting', what, 'node_modules/prettier/bin/prettier.cjs', ['--check', ...args]));
  }
  return Promise.all(runs);
}

/** The tests, through Vitest itself: it knows which of them a file reaches. */
async function tests(root, files) {
  const from = performance.now();
  const { createVitest } = await import('vitest/node');
  const related = files.map((f) => join(root, f).replaceAll('\\', '/'));
  const vitest = await createVitest({ root, run: true, watch: false, related, reporters: ['minimal'] });
  try {
    // What Vitest's own command does first: without it the reporter has nothing to write with.
    await vitest.standalone();
    const path = (spec) => relative(root, spec.moduleId).replaceAll('\\', '/');
    const every = await vitest.globTestSpecifications();
    const plan = testsToRun({
      changed: files.filter((f) => f.startsWith('src/')),
      related: files.length ? (await vitest.getRelevantTestSpecifications()).map(path) : [],
      readers: every.map(path).filter((t) => readsText(readFileSync(join(root, t), 'utf8'))),
      all: every.map(path),
    });
    const result = await vitest.runTestSpecifications(every.filter((spec) => plan.tests.includes(path(spec))));
    const ran = result.testModules.reduce((n, m) => n + [...m.children.allTests()].length, 0);
    const ok = ran > 0 && result.unhandledErrors.length === 0 && result.testModules.every((m) => m.ok());
    const reach = plan.tooMany
      ? `more than ${FEW} files, so only the ${plan.reached} beside it`
      : `${plan.reached} files`;
    const what = `${ran} in ${result.testModules.length} files; the change reaches ${reach}`;
    return { name: 'tests', what, ok, out: ran ? '' : 'No test ran.', time: seconds(from) };
  } finally {
    await vitest.close();
  }
}

/** What this check leaves to another one, so nobody takes a green line for more than it is. */
function notHere(changed) {
  const specs = changed.filter((f) => /^web\/e2e\/.*\.spec\.ts$/.test(f)).map((f) => f.slice('web/'.length));
  return [
    changed.some((f) => /^web\/src\/.*\.(tsx|css)$/.test(f)) &&
      'If this changes a screen, run its end-to-end test too: npm run e2e -- e2e/<screen>.spec.ts',
    specs.length > 0 && `Changed end-to-end tests: npm run e2e -- ${specs.join(' ')}`,
    changed.some((f) => /^web\/(package(-lock)?\.json|vite\.config\.ts)$/.test(f)) &&
      'The tools or their settings changed, which reaches everything: npm run check',
    changed.some((f) => /^desktop\/src-tauri\/.*\.(rs|toml|json)$/.test(f)) &&
      'The desktop app changed: cargo test, in desktop/src-tauri',
    'GitHub runs every test before the merge.',
  ].filter(Boolean);
}

async function main() {
  const web = realpathSync.native(join(dirname(fileURLToPath(import.meta.url)), '..'));
  const here = join(web, 'test', 'check-quick.mjs');
  // Vitest loads itself twice, and fails, when the terminal's folder has another case than the disk's (c:\ in VS Code).
  if (process.cwd() !== web || process.argv[1] !== here) {
    if (process.env.CHECK_QUICK_AGAIN) throw new Error(`This has to run from ${web}, and is in ${process.cwd()}.`);
    const env = { ...process.env, CHECK_QUICK_AGAIN: '1' };
    process.exitCode = spawnSync(process.execPath, [here], { cwd: web, env, stdio: 'inherit' }).status ?? 1;
    return;
  }
  const repository = join(web, '..');
  const { changed, gone, untracked } = changedFiles((args) =>
    execFileSync('git', args, {
      cwd: repository,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 2 ** 26,
    }),
  );
  console.log(`${changed.length} files differ from origin/main, ${untracked.length} of them new to git.`);
  const files = changed.filter((f) => f.startsWith('web/')).map((f) => f.slice('web/'.length));
  const there = files.filter((f) => existsSync(join(web, f)));

  const broken = (e) => ({ name: 'tests', what: 'could not run', ok: false, out: String(e.stack ?? e), time: '' });
  const done = (await Promise.all([tools(there), tests(web, files).catch(broken)])).flat();
  console.log('');
  for (const r of done) if (!r.ok) console.log(`--- ${r.name}\n${r.out.trim()}\n`);
  for (const r of done) console.log(`${r.ok ? 'ok    ' : 'FAILED'} ${r.name.padEnd(10)} ${r.what} (${r.time})`);
  if (gone.length) console.log(`       ${gone.length} deleted files: only the types and the tests can tell.`);
  for (const line of notHere(changed)) console.log(`       ${line}`);
  process.exitCode = done.every((r) => r.ok) ? 0 : 1;
}

// Only when it is run, not when its rules are tested (src/checks.test.ts).
if (process.argv[1]?.replaceAll('\\', '/').endsWith('test/check-quick.mjs')) {
  await main().catch((e) => {
    console.error(`FAILED ${e.message}`);
    process.exitCode = 1;
  });
}
