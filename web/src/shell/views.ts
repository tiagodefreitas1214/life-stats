// The page's views, by what the address calls them, and the sections of the bar, in its order on every screen
// (design.md, "Navigation and layout").
import { t } from '../i18n';
import type { UiIconName } from '../icons/interface';

/** The buttons of the bar. Profile goes between Timeline and Settings once the game and the account exist (its icon
    is 'user'): five is the final number, and the bar already has room for it. A new feature joins one of these. */
export const SECTIONS = [
  { view: 'today', icon: 'notebook-pen' },
  { view: 'stats', icon: 'chart-column' },
  { view: 'timeline', icon: 'milestone' },
  { view: 'settings', icon: 'settings' },
] as const satisfies readonly { view: string; icon: UiIconName }[];

export type View = (typeof SECTIONS)[number]['view'];

/** Every view the page can draw: each is a section of the bar. */
export const VIEWS: readonly View[] = SECTIONS.map((s) => s.view);

/** "Log", "Registro": a view's name, as its button in the bar says it. */
export const viewName = (view: View): string => t('tabs.' + view);

export const isView = (s: string): s is View => (VIEWS as readonly string[]).includes(s);
