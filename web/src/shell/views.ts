// The page's sections, in tab order: what the address calls each one, and the name on its tab.
import { t } from '../i18n';

export const VIEWS = [
  { view: 'today' },
  { view: 'stats' },
  { view: 'records' },
  { view: 'timeline' },
  { view: 'missing' },
  { view: 'settings' },
] as const;

export type View = (typeof VIEWS)[number]['view'];

/** "Log", "Registro": the name on a view's tab. */
export const viewName = (view: View): string => t('tabs.' + view);

export const isView = (s: string): s is View => VIEWS.some((v) => v.view === s);
