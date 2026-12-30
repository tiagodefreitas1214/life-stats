// The "i" at the top right of the four parts of Stats that draw something (docs/specs/design/stats.md, "How to read a
// chart"): it says how to read what is drawn there now, with a small made-up example and a few sentences, and for two
// metrics how they are compared (explain.ts says which). On a laptop it is a panel over the part, inside the window; on
// a phone the sheet. It closes with its ✕, Escape, a press outside or its own button, and the focus comes back to that
// button.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { usePhone } from '../components/useWide';
import { t } from '../i18n';
import { onPressOutside } from '../log/pressOutside';
import { Button, IconButton } from '../parts/Button';
import { Sheet, SheetHead, usePageOf } from '../parts/Sheet';
import { COMPARED, isPair, sentenceOf, titleOf, type Explained } from './explain';
import { ExplainExample } from './ExplainExample';

interface Props {
  /** The part it is on, by its heading: four of them are on one page. */
  about: string;
  /** Its drawings, each with what is true of it. With none there is nothing to explain, and no button. */
  parts: readonly Explained[];
}

export function InfoButton({ about, parts }: Props) {
  const [page, setPage] = useState<'closed' | 'drawing' | 'compared'>('closed');
  const root = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  if (!parts.length) return null;

  const close = () => setPage('closed');
  const second = page === 'compared' && parts.some(isPair);
  const shown = second ? [COMPARED] : parts;
  const opened = {
    title: shown.length > 1 ? t('explain.heading') : titleOf(shown[0]!.kind),
    onClose: close,
    onBack: second ? () => setPage('drawing') : undefined,
    children: <Explanation parts={shown} onCompared={() => setPage('compared')} />,
  };
  return (
    <div className="info" ref={root}>
      <IconButton
        icon="info"
        className={'info-button' + (page === 'closed' ? '' : ' is-on')}
        label={t('explain.open', { part: about })}
        aria-expanded={page !== 'closed'}
        aria-haspopup="dialog"
        onClick={() => setPage(page === 'closed' ? 'drawing' : 'closed')}
      />
      {page === 'closed' ? null : phone ? (
        <Sheet {...opened} closesOutside />
      ) : (
        <InfoPanel {...opened} root={root} drawings={shown.length} />
      )}
    </div>
  );
}

interface ExplanationProps {
  parts: readonly Explained[];
  onCompared?: () => void;
  /** Each under its own name: with more than one, where the heading can't be it. */
  titled?: boolean;
}

/** Each drawing with its example and its sentences; of two metrics, the way to how they are compared. */
export function Explanation({ parts, onCompared, titled = parts.length > 1 }: ExplanationProps) {
  return (
    <div className="explain" data-drawings={parts.length}>
      {parts.map((part) => (
        <section key={part.kind}>
          {titled ? <h3>{titleOf(part.kind)}</h3> : null}
          <ExplainExample of={part} />
          {part.says.map((say) => {
            const { lead, rest } = sentenceOf(say);
            return (
              <p key={say}>
                <b>{lead}</b>
                {rest}
              </p>
            );
          })}
          {isPair(part) ? <Button onClick={onCompared}>{titleOf('compared')}</Button> : null}
        </section>
      ))}
    </div>
  );
}

interface PanelProps {
  title: string;
  onClose: () => void;
  onBack?: () => void;
  children: ReactNode;
  /** What holds the button and the panel: a press anywhere else closes it. */
  root: RefObject<HTMLElement | null>;
  drawings: number;
}

/** Between the panel and its button, and between it and the edges of the window, in px. */
const GAP = 8;

/**
 * Under its button while all of it fits there; else as high up as it needs, beside the button, which stays in reach. It
 * is never higher than the window between its bars: then it scrolls inside.
 */
function place(root: HTMLElement, panel: HTMLElement) {
  const button = root.getBoundingClientRect();
  // What the bars cover at each edge is what the page already leaves free when it scrolls to something.
  const bars = getComputedStyle(document.documentElement);
  const covered = (css: string) => parseFloat(css) || 0;
  const top = covered(bars.scrollPaddingTop) + GAP;
  const bottom = window.innerHeight - covered(bars.scrollPaddingBottom) - GAP;
  const fit = (beside: boolean) => {
    panel.toggleAttribute('data-beside', beside);
    panel.style.maxWidth = `${Math.floor((beside ? button.left : button.right) - 2 * GAP)}px`;
    panel.style.maxHeight = `${Math.floor(bottom - top)}px`;
    return panel.offsetHeight;
  };
  const under = button.bottom + GAP;
  const at = under + fit(false) <= bottom ? under : Math.max(top, bottom - fit(true));
  panel.style.top = `${Math.round(at - button.top)}px`;
}

function InfoPanel({ title, onClose, onBack, children, root, drawings }: PanelProps) {
  const panel = useRef<HTMLDivElement>(null);
  const heading = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const page = useRef<HTMLDivElement>(null);
  usePageOf(heading, onBack ? 1 : 0, page);
  useLayoutEffect(() => {
    const again = () => {
      if (root.current && panel.current) place(root.current, panel.current);
    };
    again();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  });
  useEffect(() => {
    const [holder, node] = [root.current, panel.current];
    document.getElementById(heading)?.focus({ preventScroll: true });
    const stop = onPressOutside(
      () => holder,
      () => close.current(),
    );
    return () => {
      stop();
      // Not when a press outside gave it to something else.
      const now = document.activeElement;
      if (!now || now === document.body || node?.contains(now)) holder?.querySelector('button')?.focus({ preventScroll: true }); // prettier-ignore
    };
  }, [root, heading]);
  return (
    <div className="info-panel" role="dialog" aria-labelledby={heading} data-drawings={drawings} ref={panel}>
      <SheetHead id={heading} title={title} onClose={onClose} onBack={onBack} />
      <div className="sheet-body" key={String(!!onBack)} ref={page}>
        {children}
      </div>
    </div>
  );
}
