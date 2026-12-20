// The lint rule that keeps the page off the network (ADR 0002, 0012): its data is in its own database, behind the
// repository, so no module may fetch.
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
    for (const repository of ['src/repository/local.ts', 'src/repository/memory.ts']) {
      expect(await rulesBroken("export const x = () => fetch('/api');\n", repository), repository).toContain(
        'no-restricted-globals',
      );
    }
  },
  COLD_START_MS,
);
