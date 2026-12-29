// A category on the Log: one card with its name, which opens its menu, as the "⋯" on its line does, how many of its metrics
// that wait for an answer have one, and its rows. It folds to one line, by hand or once nothing in it is left to answer today (LogView.tsx says
// when); nothing is stored either way.
import { useLayoutEffect, useRef, type FocusEvent, type ReactNode } from 'react';
import { CatDot } from '../components/CatDot';
import { Steady } from '../components/Steady';
import { catVars, type CategoryWithSlot } from '../data';
import { categoryChoices, metricsOf } from '../editor/choices';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { focusMenu, useMenu } from '../parts/Menu';

interface CategoryProps {
  cat: CategoryWithSlot;
  count: { done: number; total: number };
  folded: boolean;
  onFold: (folded: boolean) => void;
  children: ReactNode;
}

export function Category({ cat, count: { done, total }, folded, onFold, children }: CategoryProps) {
  const root = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const fold = useRef<HTMLButtonElement>(null);
  /** The focus was in it when it was last drawn: as it folds by itself, its line takes it. */
  const focused = useRef(false);
  useLayoutEffect(() => {
    if (folded && focused.current && document.activeElement === document.body)
      fold.current?.focus({ preventScroll: true });
  }, [folded]);

  const name = (
    <h2 data-user-text={cat.own || undefined} data-name="">
      <CatDot />
      {cat.label}
    </h2>
  );
  const menu = useMenu(
    {
      label: t('log.categoryMenu', { name: cat.label }),
      title: {
        mark: <CatDot />,
        name: cat.label,
        own: cat.own,
        line: t('menu.category', { count: metricsOf(cat) }),
      },
      items: () => categoryChoices(cat, () => focusMenu(root.current)),
    },
    head,
  );
  return (
    <section
      ref={root}
      className={'surface cat' + (folded ? ' is-folded' : '')}
      id={'log-' + cat.key}
      data-moves={'log-' + cat.key}
      style={catVars(cat)}
      onFocus={() => void (focused.current = true)}
      onBlur={(e: FocusEvent) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) focused.current = false;
      }}
    >
      <div className="cathead" ref={head}>
        {/* Folded, a press anywhere on its line opens it: only the "⋯" opens the menu. */}
        {folded ? name : menu.name(name)}
        <span className="dots">{menu.dots(folded)}</span>
        <button
          ref={fold}
          type="button"
          className="catfold"
          aria-expanded={!folded}
          aria-label={total ? t('log.answered', { name: cat.label, done, total }) : cat.label}
          data-user-text={(!total && cat.own) || undefined}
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
