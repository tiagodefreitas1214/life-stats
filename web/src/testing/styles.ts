// Every style of the app as one text, in the order the page loads it, for the tests that read styles: style.css is only
// the ordered list of the files in styles/, and parts.css comes after it (index.html).
import list from '../style.css?raw';
import parts from '../parts/parts.css?raw';

const files = import.meta.glob('../styles/**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

/** The files `sheet` brings in, in its order. It throws at a rule of its own: rules belong in the files. */
export function importsOf(sheet: string): string[] {
  const plain = sheet.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  return plain.split(/\s*\n\s*/).map((line) => {
    const file = /^@import '\.\/styles\/([\w/-]+\.css)';$/.exec(line)?.[1];
    if (!file) throw new Error(`style.css only lists the files of styles/, and this isn't one: ${line}`);
    return file;
  });
}

/** `sheets` by file, joined in the order of `order`. A file left out of either is a style nothing would check. */
export function inOrder(order: string[], sheets: Record<string, string>): string {
  const missing = order.filter((file) => !sheets[file]);
  const forgotten = Object.keys(sheets).filter((file) => !order.includes(file));
  if (missing.length) throw new Error(`style.css imports what isn't in styles/, or is empty: ${missing.join(', ')}`);
  if (forgotten.length) throw new Error(`styles/ has files that style.css doesn't import: ${forgotten.join(', ')}`);
  if (new Set(order).size < order.length) throw new Error('style.css imports a file twice');
  return order.map((file) => sheets[file]).join('\n');
}

/** Each file of styles/ by its name. Checked out with Windows line endings on Windows, Unix ones elsewhere. */
export const styleFiles: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, css]) => [path.replace('../styles/', ''), css.replace(/\r\n/g, '\n')]),
);

/** What style.css brings in, whole. */
export const styleCss = inOrder(importsOf(list), styleFiles);

/** The styles of the parts (parts/parts.css). */
export const partsCss = parts.replace(/\r\n/g, '\n');

/** Every style of the app, in the order index.html loads them. */
export const appCss = styleCss + partsCss;
