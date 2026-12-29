// How strong a mark of Stats is drawn, with no DOM (docs/specs/design/charts.md, "One colour, stronger with more"): one
// hue from pale to strong, 0 to 1. With a goal or a limit there is a clear step at it, so nobody has to look twice.

/** The app's own numbers: where the pale part ends, where the strong part starts, and where the middle tone is. */
export const TONE = { pale: 0.2, strong: 0.62, middle: 0.55 } as const;

const share = (x: number, of: number): number => (of > 0 ? Math.min(1, Math.max(0, x / of)) : 0);

/** What a mark is held against: the goal or the limit, and whether it is reached or passed. */
export interface Step {
  line: number;
  past: boolean;
}

/** The tone of `value` when the largest there is, or can be, is `most`. */
export function toneOf(value: number, most: number, step: Step | null): number {
  if (!step) return share(value, most);
  if (!step.past) return TONE.pale * share(value, step.line);
  return TONE.strong + (1 - TONE.strong) * share(value - step.line, most - step.line);
}

/** A tone as the page paints it: between the three of the palette (styles/tokens.css). */
export function toneColor(tone: number): string {
  const up = tone >= TONE.middle;
  const [from, to] = up ? ['middle', 'high'] : ['low', 'middle'];
  const at = up ? (tone - TONE.middle) / (1 - TONE.middle) : tone / TONE.middle;
  return `color-mix(in srgb, var(--tone-${to}) ${Math.round(at * 1000) / 10}%, var(--tone-${from}))`;
}

/** The colour of a part of a column of levels, over the card: null is an empty one, only its outline. */
export const levelColor = (tone: number | null): string =>
  tone === null
    ? 'var(--card)'
    : tone >= 1
      ? 'var(--glass)'
      : `color-mix(in srgb, var(--glass) ${Math.round(tone * 1000) / 10}%, var(--card))`;
