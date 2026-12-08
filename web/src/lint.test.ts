// The lint rule that keeps the network behind the repository (ADR 0002): only src/repository/http.ts may fetch.
import { ESLint } from 'eslint';
import { expect, test } from 'vitest';

const eslint = new ESLint();
/** ESLint loads every plugin on its first run: several seconds while the other test files run alongside. */
const COLD_START_MS = 30_000;

async function rulesBroken(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId);
}

test(
  'a view that fetches is stopped by the linter',
  async () => {
    expect(await rulesBroken("fetch('/api/config');\n", 'src/log/session.ts')).toContain('no-restricted-globals');
    expect(await rulesBroken("window.fetch('/api/config');\n", 'src/stats/place.ts')).toContain(
      'no-restricted-properties',
    );
    expect(await rulesBroken("export const x = () => fetch('/api');\n", 'src/repository/memory.ts')).toContain(
      'no-restricted-globals',
    );
  },
  COLD_START_MS,
);

test('the HTTP repository may fetch', async () => {
  expect(await rulesBroken("export const x = () => fetch('/api');\n", 'src/repository/http.ts')).toEqual([]);
});
