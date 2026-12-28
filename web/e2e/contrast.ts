// How far apart two colours are, as WCAG counts it (AA), and the same read from a page as it is drawn: each text and
// each icon against what is under it. Shared by colors.spec.ts and parts.spec.ts.
import type { Locator } from '@playwright/test';

/** What text needs, and what an icon or an outline does. */
export const TEXT = 4.5;
export const GRAPHIC = 3;

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
export const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

interface Drawn {
  what: string;
  icon: boolean;
  ink: number[];
  /** The colours under it: one, or each stop of a gradient. */
  under: number[][];
}

/**
 * Every text and icon inside `root` that is on screen, its colour and the colours of the nearest surface under it. What
 * is off (disabled) is left out, as WCAG does. A brightness filter (a button pointed at) counts on both.
 */
const drawnIn = (root: Locator) =>
  root.evaluate((el): Drawn[] => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const read = new Map<string, number[]>();
    const rgba = (color: string) => {
      const known = read.get(color);
      if (known) return known;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const found = [...ctx.getImageData(0, 0, 1, 1).data];
      read.set(color, found);
      return found;
    };
    const COLOR = /(?:rgba?|color|oklab|oklch)\([^()]*\)/g;
    const surface = (from: Element): number[][] => {
      for (let n: Element | null = from; n; n = n.parentElement) {
        const style = getComputedStyle(n);
        const solid = (colors: string[]) => colors.map(rgba).filter((c) => c[3] === 255);
        const stops = solid(style.backgroundImage.match(COLOR) ?? []); // a glow you see through isn't the surface
        const own = stops.length ? stops : solid([style.backgroundColor]);
        if (own.length) return own.map((c) => c.slice(0, 3));
      }
      return [[255, 255, 255]];
    };
    const bright = (from: Element) => {
      let by = 1;
      for (let n: Element | null = from; n; n = n.parentElement) {
        by *= Number(getComputedStyle(n).filter.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1);
      }
      return (c: number[]) => c.slice(0, 3).map((v) => Math.min(255, v * by));
    };
    const out: Drawn[] = [];
    for (const n of el.querySelectorAll('*')) {
      const icon = n.matches('svg.ui-icon, svg.icon');
      const words = [...n.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && c.textContent!.trim());
      if (!icon && !words) continue;
      if (n.closest(':disabled, [aria-disabled="true"], .vh, label:has(:disabled), .slide:has(:disabled)')) continue;
      if (!n.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const lit = bright(n);
      const name = icon ? 'icon ' + n.getAttribute('data-icon') : '"' + n.textContent!.trim().slice(0, 30) + '"';
      const at = n.closest('[data-show]')?.getAttribute('data-show');
      out.push({
        what: name + (at ? ' (' + at + ')' : ''),
        icon,
        ink: lit(rgba(getComputedStyle(n)[!icon && n instanceof SVGElement ? 'fill' : 'color'])),
        under: surface(n).map(lit),
      });
    }
    return out;
  });

/** What is too faint inside `root`, in words; and how many texts and icons were read. */
export async function tooFaint(root: Locator): Promise<{ read: number; faint: string[] }> {
  const drawn = await drawnIn(root);
  const faint = drawn.flatMap(({ what, icon, ink, under }) => {
    const ratio = Math.min(...under.map((u) => contrast(ink, u)));
    const min = icon ? GRAPHIC : TEXT;
    return ratio < min ? [`${what} is ${ratio.toFixed(2)}:1, not ${min}`] : [];
  });
  return { read: drawn.length, faint };
}
