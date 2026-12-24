// What a section of the bar opens: a tab panel named by its button, and whether it is hidden. Every view is drawn in
// one; a view without a button of its own (shell/views.ts) carries its name itself.
import type { ComponentProps } from 'react';
import { panelId, tabId } from './Tabs';
import { sectionOf, viewName, type View } from './views';

type SectionProps = Omit<ComponentProps<'section'>, 'id' | 'className' | 'role' | 'aria-label' | 'aria-labelledby'>;

export function Panel({ view, ...rest }: { view: View } & SectionProps) {
  const name = sectionOf(view) === view ? { 'aria-labelledby': tabId(view) } : { 'aria-label': viewName(view) };
  return <section id={panelId(view)} className="view" role="tabpanel" {...name} {...rest} />;
}
