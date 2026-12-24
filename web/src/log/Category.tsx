// A category on the Log: one card with its name, which opens its menu, how many of its metrics that wait for an answer
// have one, and its rows. It folds to one line, by hand or once nothing in it is left to answer today (LogView.tsx says
// when); nothing is stored either way.
import { useLayoutEffect, useRef, type FocusEvent, type ReactNode } from 'react';
import { CatDot } from '../components/CatDot';
import { Steady } from '../components/Steady';
import { catVars, type CategoryWithSlot } from '../data';
import { openPause } from '../editor/open';
import { metricsIn, pausedToday, resumeNow, type PauseFor } from '../editor/pause';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { Menu, type MenuItem } from '../parts/Menu';

interface CategoryProps {
  cat: CategoryWithSlot;
  count: { done: number; total: number };
  folded: boolean;
  onFold: (folded: boolean) => void;
  children: ReactNode;
}

export function Category({ cat, count: { done, total }, folded, onFold, children }: CategoryProps) {
  const fold = useRef<HTMLButtonElement>(null);
  /** The focus was in it when it was last drawn: as it folds by itself, its line takes it. */
  const focused = useRef(false);
  useLayoutEffect(() => {
    if (folded && focused.current && document.activeElement === document.body)
      fold.current?.focus({ preventScroll: true });
  }, [folded]);

  const name = (
    <h2 data-user-text={cat.own || undefined}>
      <CatDot />
      {cat.label}
    </h2>
  );
  const items = folded ? [] : itemsOf(cat);
  return (
    <section
      className={'surface cat' + (folded ? ' is-folded' : '')}
      id={'log-' + cat.key}
      style={catVars(cat)}
      onFocus={() => void (focused.current = true)}
      onBlur={(e: FocusEvent) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) focused.current = false;
      }}
    >
      <div className="cathead">
        {items.length ? (
          <Menu label={t('log.categoryMenu', { name: cat.label })} items={items}>
            <span className="namebtn">{name}</span>
          </Menu>
        ) : (
          name
        )}
        <button
          ref={fold}
          type="button"
          className="catfold"
          aria-expanded={!folded}
          aria-label={total ? t('log.answered', { name: cat.label, done, total }) : cat.label}
          title={t(folded ? 'log.unfold' : 'log.fold')}
          onClick={() => onFold(!folded)}
        >
          {/* Nothing in it waits for an answer: no "0 of 0". As wide as when all are, so nothing beside it moves. */}
          {total ? (
            <span className={'catcount' + (done === total ? ' is-done' : '')} id={'count-' + cat.key}>
              {done === total ? <UiIcon name="check" /> : null}
              <Steady widest={[t('log.countOf', { done: total, total })]}>{t('log.countOf', { done, total })}</Steady>
            </span>
          ) : null}
          <UiIcon name="chevron-down" />
        </button>
      </div>
      {folded ? null : <div className="rows">{children}</div>}
    </section>
  );
}

/** "Pause…", or "Resume" once every metric of it in use is paused today. None for an "Other" that isn't stored. */
function itemsOf(cat: CategoryWithSlot): MenuItem[] {
  if (cat.id === null) return [];
  const f: PauseFor = { scope: { category: cat.id }, name: cat.label };
  const metrics = metricsIn(f.scope);
  if (metrics.length && metrics.every(pausedToday))
    return [
      {
        icon: 'circle-play',
        text: t('pause.resume'),
        label: t('pause.resumeCategoryLabel', { name: cat.label }),
        onPick: () => void resumeNow(f),
      },
    ];
  return [
    {
      icon: 'circle-pause',
      text: t('pause.menu'),
      label: t('pause.categoryLabel', { name: cat.label }),
      onPick: () => openPause({ for: f, options: {} }),
    },
  ];
}
