// The tab bar: a tab list as WAI-ARIA describes it (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/). Only the open
// tab is in the Tab order; the arrow keys, Home and End move between tabs and open the one they land on.
import { useRef, type KeyboardEvent } from 'react';
import { t } from '../i18n';
import { VIEWS, viewName, type View } from './views';

export const tabId = (view: View) => 'tab-' + view;
export const panelId = (view: View) => 'view-' + view;

export function Tabs({ open, onOpen }: { open: View; onOpen: (view: View) => void }) {
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    // From the tab that has the focus: it moves at once, while the view it opens may still be loading.
    const at = VIEWS.findIndex((v) => tabId(v.view) === e.currentTarget.id);
    const last = VIEWS.length - 1;
    const to =
      e.key === 'ArrowRight'
        ? at === last
          ? 0
          : at + 1
        : e.key === 'ArrowLeft'
          ? at === 0
            ? last
            : at - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    const next = to === null ? undefined : VIEWS[to];
    if (!next) return;
    e.preventDefault();
    list.current?.querySelector<HTMLButtonElement>('#' + tabId(next.view))?.focus();
    onOpen(next.view);
  }

  return (
    <nav className="tabs" aria-label={t('tabs.label')}>
      {/* display: contents, so the nav lays out the tabs as if this element weren't there */}
      <div className="tablist" role="tablist" aria-label={t('tabs.label')} ref={list}>
        {VIEWS.map(({ view }) => (
          <button
            key={view}
            type="button"
            role="tab"
            id={tabId(view)}
            aria-controls={panelId(view)}
            aria-selected={view === open}
            tabIndex={view === open ? 0 : -1}
            onClick={() => onOpen(view)}
            onKeyDown={onKeyDown}
          >
            {viewName(view)}
          </button>
        ))}
      </div>
    </nav>
  );
}
