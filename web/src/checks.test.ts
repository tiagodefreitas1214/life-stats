// The checks themselves: a check that passes without having looked is worse than none. `npm run check:quick` on this
// computer (test/check-quick.mjs), and on GitHub the end-to-end tests in parts, whose last job has the name `main`
// requires (.github/workflows/ci.yml, test/e2e-parts.mjs).
import { describe, expect, test } from 'vitest';
import ci from '../../.github/workflows/ci.yml?raw';
import playwright from '../playwright.config';
import { changedFiles, FEW, readsText, testsToRun } from '../test/check-quick.mjs';
import { whatIsMissing } from '../test/e2e-parts.mjs';

describe('check:quick', () => {
  /** A git that answers with what it is given: the common commit, what differs from it, what is gone, what is new. */
  const git =
    (says: { base?: string; differs?: string[]; gone?: string[]; untracked?: string[] }) => (args: string[]) => {
      if (args[0] === 'merge-base') return says.base ?? 'a1b0660\n';
      const list =
        args[0] === 'ls-files' ? says.untracked : args.includes('--diff-filter=D') ? says.gone : says.differs;
      return (list ?? []).map((name) => name + '\0').join('');
    };

  test('looks at the commits of the branch, at what isn’t committed and at new files, each once', () => {
    const asked: string[][] = [];
    const answer = git({
      differs: ['web/src/b.ts', 'web/src/old.ts'],
      gone: ['web/src/old.ts'],
      untracked: ['a ñ.md'],
    });
    const found = changedFiles((args) => {
      asked.push(args);
      return answer(args);
    });
    expect(found).toEqual({
      changed: ['a ñ.md', 'web/src/b.ts', 'web/src/old.ts'],
      gone: ['web/src/old.ts'],
      untracked: ['a ñ.md'],
    });
    // Against the commit alone, and not HEAD: git then compares the files as they are, committed or not.
    expect(asked[0]).toEqual(['merge-base', 'origin/main', 'HEAD']);
    expect(asked[1]!.at(-1)).toBe('a1b0660');
  });

  test('fails, and says why, when git can’t say what changed', () => {
    const broken = () => {
      throw Object.assign(new Error('exit 128'), { stderr: 'fatal: Not a valid object name origin/main' });
    };
    expect(() => changedFiles(broken)).toThrow(/nothing was checked[^]*origin\/main[^]*git fetch origin main/);
    expect(() => changedFiles(git({ base: '' }))).toThrow(/no commit in common.*nothing was checked/);
    // Also when the second question is the one that fails.
    const half = (args: string[]) => (args[0] === 'ls-files' ? broken() : git({ differs: ['x'] })(args));
    expect(() => changedFiles(half)).toThrow(/nothing was checked/);
  });

  test('fails when nothing changed: there is nothing it could have checked', () => {
    expect(() => changedFiles(git({}))).toThrow(/Nothing differs from origin\/main, so nothing was checked/);
  });

  const readers = ['src/style.test.ts'];
  const all = ['src/a/one.test.ts', 'src/a/one.more.test.tsx', 'src/a/two.test.ts', 'src/b/three.test.ts', ...readers];

  test('runs every test the change reaches, and always the ones that read files as text', () => {
    const related = ['src/a/one.test.ts', 'src/b/three.test.ts'];
    expect(testsToRun({ changed: ['src/a/one.ts'], related, readers, all })).toEqual({
      tests: ['src/a/one.test.ts', 'src/b/three.test.ts', 'src/style.test.ts'],
      reached: 2,
      tooMany: false,
    });
    expect(testsToRun({ changed: [], related: [], readers, all }).tests).toEqual(readers);
  });

  test('a change that reaches too many runs the ones beside it: its own, or its folder’s when it has none', () => {
    const related = Array.from({ length: FEW + 1 }, (_, i) => `src/far/${i}.test.ts`);
    const run = (changed: string[]) => testsToRun({ changed, related, readers: [], all }).tests;
    expect(run(['src/a/one.ts'])).toEqual(['src/a/one.more.test.tsx', 'src/a/one.test.ts']);
    expect(run(['src/a/none.ts'])).toEqual(['src/a/one.more.test.tsx', 'src/a/one.test.ts', 'src/a/two.test.ts']);
    expect(run(['src/b/three.test.ts'])).toEqual(['src/b/three.test.ts']);
    expect(testsToRun({ changed: [], related: related.slice(1), readers: [], all }).tooMany).toBe(false);
  });

  test('knows a test that reads files as text by what it imports', () => {
    expect(readsText("import css from './style.css?raw';")).toBe(true);
    expect(readsText("import icon from '../public/icon.ico?inline';")).toBe(true);
    expect(readsText("import.meta.glob('./**/*.ts')")).toBe(true);
    expect(readsText("import { styleCss } from './testing/styles';")).toBe(true);
    expect(readsText("import { t } from './i18n';")).toBe(false);
  });
});

describe('the end-to-end tests in parts, on GitHub', () => {
  /** The lines of a job, from its key to the next one. */
  const job = (key: string) =>
    new RegExp(`^ {2}${key}:\\r?\\n((?: {4}.*\\r?\\n|\\s*\\r?\\n)*)`, 'm').exec(ci)?.[1] ?? '';
  const parts = [...job('e2e-parts').matchAll(/\{ project: ([\w-]+), part: (\d+), of: (\d+) \}/g)].map((m) => ({
    project: m[1]!,
    part: Number(m[2]),
    of: Number(m[3]),
  }));

  test('every project of Playwright is there, with all its parts', () => {
    const projects = (playwright.projects ?? []).map((p) => p.name!);
    expect(projects.length).toBeGreaterThan(1);
    expect([...new Set(parts.map((p) => p.project))].sort()).toEqual([...projects].sort());
    for (const project of projects) {
      const mine = parts.filter((p) => p.project === project);
      expect(
        mine.map((p) => p.part),
        project,
      ).toEqual(mine.map((_, i) => i + 1));
      expect(new Set(mine.map((p) => p.of)), project).toEqual(new Set([mine.length]));
    }
    expect(playwright.workers, 'some tests measure time: one after another on each machine').toBe(1);
  });

  test('the last job has the name main requires, runs always, and passes only if every part did', () => {
    const last = job('e2e');
    expect(last).toMatch(/^ {4}name: e2e\r?$/m);
    expect(last).toMatch(/^ {4}needs: e2e-parts\r?$/m);
    // Without it, a part that failed would have this one skipped, and GitHub takes a skipped check as passed.
    expect(last).toMatch(/^ {4}if: always\(\)\r?$/m);
    expect(last).toContain('"${{ needs.e2e-parts.result }}" != "success"');
    expect(last).toContain('node web/test/e2e-parts.mjs');
    // The other checks `main` requires keep their names too.
    for (const name of ['node', 'personal-data', 'desktop (windows)'])
      expect(ci).toContain(`    name: ${name}\n`.trim());
  });

  test('the sum: every test passed, in one part and only one', () => {
    const every = ['one', 'two', 'three'];
    const part = (name: string, ...passed: string[]) => ({ name, every, passed });
    expect(whatIsMissing([part('a', 'one', 'two'), part('b', 'three')])).toEqual([]);
    expect(whatIsMissing([part('a', 'one'), part('b', 'three')])).toEqual(['Not passed in any part: two']);
    expect(whatIsMissing([part('a', 'one', 'two'), part('b', 'two', 'three')])).toEqual(['Run in 2 parts: two']);
    expect(whatIsMissing([])).toEqual(['No part said what it ran.']);
    expect(whatIsMissing([part('a', ...every), part('b')])).toEqual(['b ran nothing.']);
    expect(whatIsMissing([part('a', ...every), { name: 'b', every: ['one'], passed: [] }])).toHaveLength(2);
    expect(whatIsMissing([{ name: 'a', every: [], passed: [] }])).toContain('The list of every test is empty.');
  });
});
