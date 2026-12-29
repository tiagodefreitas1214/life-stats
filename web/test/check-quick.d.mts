// The types of check-quick.mjs, for the test of its rules in src/checks.test.ts.

/** How many test files a change may reach and still have all of them run here. */
export const FEW: number;

/** Everything that differs from origin/main. Throws, in words, when git can't say, or when nothing differs. */
export function changedFiles(git: (args: string[]) => string): {
  changed: string[];
  gone: string[];
  untracked: string[];
};

/** Which test files to run: the ones the change reaches, or beside it when they are too many, and the readers. */
export function testsToRun(from: { changed: string[]; related: string[]; readers: string[]; all: string[] }): {
  tests: string[];
  reached: number;
  tooMany: boolean;
};

/** Whether a test reads files as text. */
export function readsText(source: string): boolean;
