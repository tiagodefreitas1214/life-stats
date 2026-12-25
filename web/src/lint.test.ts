// The lint rules with a reason of their own: the page stays off the network (ADR 0002, 0012), since its data is in
// its own database behind the repository, so no module may fetch; and no test mocks a module, which would change it out
// of sight for everything the test loads: a stand-in is passed as a parameter.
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

test(
  'a module mock in a test is stopped by the linter: a stand-in is passed as a parameter instead',
  async () => {
    const mock = "import { vi } from 'vitest';\nvi.mock('@tauri-apps/api/core', () => ({}));\n";
    expect(await rulesBroken(mock, 'src/db/native.test.ts')).toContain('no-restricted-properties');
    const late = "import { vi } from 'vitest';\nvi.doMock('./driver', () => ({}));\n";
    expect(await rulesBroken(late, 'src/db/native.test.ts')).toContain('no-restricted-properties');
  },
  COLD_START_MS,
);
