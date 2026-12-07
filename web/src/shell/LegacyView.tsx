// A section whose inside still belongs to an old view module (until plan step 3.6 ports it). React owns the
// <section> (its tab panel role and whether it is hidden); the markup inside is set once, then only the old module
// changes it. React never touches it again, because the markup string never changes.
import { panelId, tabId } from './Tabs';
import type { View } from './views';

export function LegacyView({ view, markup, hidden }: { view: View; markup: string; hidden: boolean }) {
  return (
    <section
      id={panelId(view)}
      className="view"
      role="tabpanel"
      aria-labelledby={tabId(view)}
      hidden={hidden}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
