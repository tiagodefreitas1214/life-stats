// What a section of the bar opens: a tab panel named by its button, and whether it is hidden. Every view is drawn in
// one.
import type { ComponentProps } from 'react';
import { panelId, tabId } from './Tabs';
import type { View } from './views';

type SectionProps = Omit<ComponentProps<'section'>, 'id' | 'className' | 'role' | 'aria-labelledby'>;

export function Panel({ view, ...rest }: { view: View } & SectionProps) {
  return <section id={panelId(view)} className="view" role="tabpanel" aria-labelledby={tabId(view)} {...rest} />;
}
