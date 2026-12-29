// What the tests of the styles read is every style there is: a file nobody imports, or a rule left in the list, fails.
import { expect, test } from 'vitest';
import { appCss, importsOf, inOrder, partsCss, styleCss } from './styles';

test('the app’s styles are read whole, in the order the page loads them', () => {
  const places = ['@font-face {', 'body {', '.creator {', '.welcome {', '.btn {'].map((rule) =>
    appCss.indexOf('\n' + rule),
  );
  expect(places.every((at) => at > 0)).toBe(true);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  // Vitest gives an empty text for a style sheet that css.include (vite.config.ts) leaves out.
  expect(styleCss.length).toBeGreaterThan(150_000);
  expect(partsCss.length).toBeGreaterThan(40_000);
});

test('a file that isn’t imported, one that isn’t there, one twice and a rule in the list each fail', () => {
  const list = "/* the page */\n@import './styles/a.css';\n@import './styles/b.css';\n";
  expect(importsOf(list)).toEqual(['a.css', 'b.css']);
  expect(inOrder(['b.css', 'a.css'], { 'a.css': 'a {}', 'b.css': 'b {}' })).toBe('b {}\na {}');
  expect(() => inOrder(['a.css'], { 'a.css': 'a {}', 'b.css': 'b {}' })).toThrow(/doesn't import: b\.css/);
  expect(() => inOrder(['a.css', 'b.css'], { 'a.css': 'a {}' })).toThrow(/isn't in styles\/, or is empty: b\.css/);
  expect(() => inOrder(['a.css', 'a.css'], { 'a.css': 'a {}' })).toThrow(/twice/);
  expect(() => importsOf(list + '.late { color: red; }')).toThrow(/only lists the files/);
});
