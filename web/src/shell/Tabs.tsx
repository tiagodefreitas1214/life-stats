// The bar with the page's sections: at the top on a laptop, with Settings as a small gear apart, and at the bottom on
// a phone, an icon and a word each. It is a tab list as WAI-ARIA describes it (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/):
// only the open section is in the Tab order; the arrow keys, Home and End move between them and open the one they
// land on.
import { useRef, type KeyboardEvent } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { SECTIONS, sectionOf, viewName, type View } from './views';

export const tabId = (view: View) => 'tab-' + view;
export const panelId = (view: View) => 'view-' + view;

/** Where a key moves from the section at `at`: round the ends, or nowhere. */
function moved(key: string, at: number): number | null {
  const last = SECTIONS.length - 1;
  if (key === 'ArrowRight') return at === last ? 0 : at + 1;
  if (key === 'ArrowLeft') return at === 0 ? last : at - 1;
  if (key === 'Home') return 0;
  return key === 'End' ? last : null;
}

export function Tabs({ open, onOpen }: { open: View; onOpen: (view: View) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const chosen = sectionOf(open);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    // From the section that has the focus: it moves at once, while the view it opens may still be loading.
    const to = moved(
      e.key,
      SECTIONS.findIndex((s) => tabId(s.view) === e.currentTarget.id),
    );
    const next = to === null ? undefined : SECTIONS[to];
    if (!next) return;
    e.preventDefault();
    list.current?.querySelector<HTMLButtonElement>('#' + tabId(next.view))?.focus();
    onOpen(next.view);
  }

  const button = ({ view, icon }: (typeof SECTIONS)[number]) => (
    <button
      key={view}
      type="button"
      role="tab"
      id={tabId(view)}
      aria-controls={panelId(view === chosen ? open : view)}
      aria-selected={view === chosen}
      tabIndex={view === chosen ? 0 : -1}
      title={view === 'settings' ? viewName(view) : undefined} // on a laptop its word isn't shown
      onClick={() => onOpen(view)}
      onKeyDown={onKeyDown}
    >
      <span className="tab-icon">
        <UiIcon name={icon} />
      </span>
      <span className="tab-word">{viewName(view)}</span>
    </button>
  );
  const settings = SECTIONS.length - 1;
  return (
    <nav className="tabs" aria-label={t('tabs.label')}>
      <div className="tablist" role="tablist" aria-label={t('tabs.label')} ref={list}>
        {/* the pill of a laptop's bar, which the gear is outside of; on a phone it has no box */}
        <div className="tabs-pill" role="presentation">
          {SECTIONS.slice(0, settings).map(button)}
        </div>
        {button(SECTIONS[settings]!)}
      </div>
    </nav>
  );
}
