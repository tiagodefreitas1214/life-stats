// The colours a metric or a category can have (step 5.8b): the one place for the set. Each is stored as its token
// name ("blue"), never as a hex value, so every look draws its own shade: styles/tokens.css defines `--color-<name>` once per
// mode, soft, each 3:1 or more against every look's page, cards and boxes (e2e/colors.spec.ts), since they draw
// icons, edges and chart lines, never text. Colour is never the only sign of anything: a name always sits beside it.
// The set is the Redesign's; it changes here and in styles/tokens.css only.
import { t } from './i18n';

/** The colours offered, in the order screen 4 shows them. The first five are the categories' colours by place. */
export const COLORS = ['blue', 'orange', 'green', 'violet', 'pink', 'teal', 'red', 'gold'] as const;
export type ColorName = (typeof COLORS)[number];

export const isColor = (name: string | null | undefined): name is ColorName =>
  !!name && (COLORS as readonly string[]).includes(name);

/** A colour as CSS: `var(--color-blue)`. */
export const colorVar = (name: ColorName): string => 'var(--color-' + name + ')';

/** A colour's name in the page's language, for a screen reader and History: "Blue". */
export const colorLabel = (name: ColorName): string => t('color.' + name);
