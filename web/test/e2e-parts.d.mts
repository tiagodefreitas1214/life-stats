// The types of e2e-parts.mjs, for the test of its rules in src/checks.test.ts.
import type { Reporter } from '@playwright/test/reporter';

/** What is wrong with the parts, in words; nothing when, together, they passed every test once. */
export function whatIsMissing(parts: { name: string; every: string[]; passed: string[] }[]): string[];

export default class PartReporter implements Reporter {}
