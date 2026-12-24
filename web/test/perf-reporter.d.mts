// The types of perf-reporter.mjs, for the test of its words in src/project.test.ts.
import type { Reporter } from '@playwright/test/reporter';

/** The log measured, in words: "five years of made-up days", or "365 made-up days of 200 metrics". */
export function logIn(log: { days: number; metrics: number }): string;

export default class PerfReporter implements Reporter {}
