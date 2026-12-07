// The format check must pass on a Windows checkout. Git stores LF and checks text files out with CRLF there
// (.gitattributes: `* text=auto`), so Prettier has to accept either line ending.
import { check, format, resolveConfig } from 'prettier';
import { expect, test } from 'vitest';

test('a file checked out with Windows line endings passes the format check', async () => {
  const options = { ...(await resolveConfig(new URL('./util.ts', import.meta.url))), filepath: 'util.ts' };
  const source = await format('export const twice = (n: number): number => {\n  return n * 2;\n};\n', options);
  expect(source).toContain('\n');
  expect(await check(source, options)).toBe(true);
  expect(await check(source.replace(/\r?\n/g, '\r\n'), options)).toBe(true);
});
