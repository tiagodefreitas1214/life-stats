// The page's sections, in tab order: what the address calls each one and the name on its tab.
export const VIEWS = [
  { view: 'today', name: 'Log' },
  { view: 'stats', name: 'Stats' },
  { view: 'records', name: 'Records' },
  { view: 'timeline', name: 'Timeline' },
  { view: 'missing', name: 'Missing data' },
  { view: 'settings', name: 'Settings' },
] as const;

export type View = (typeof VIEWS)[number]['view'];

export const isView = (s: string): s is View => VIEWS.some((v) => v.view === s);
