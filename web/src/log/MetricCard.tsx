// One metric's card on the Log: its name and hint, its menu (on the Log), its control, a mark on a value logged
// another way or kept from an earlier day, how the week stands, and, on a paused day, that it is paused, with Resume
// while the pause covers today (step 5.11a): greyed, and still answered as any day; on a skipped day, that it is
// skipped, with Ask again for its own skip (step 5.11b); once answered, "Next: Journal" for each metric that comes
// after it and is still to answer (step 5.12). It draws what it is given, so the
// Log (from the store and the open day's draft) and the creator's preview (from a definition not saved yet) show the
// same card.
import type { ReactNode } from 'react';
import { ImportantMark } from '../components/ImportantMark';
import { ProgressBar } from '../components/ProgressBar';
import { t } from '../i18n';
import { metricVars } from '../data';
import { Icon } from '../icons/Icon';
import { isImportant } from '../metrics/defs';
import type { ReadingMark } from '../metrics/reading';
import type { Answer } from '../repository/types';
import { shortDate } from '../util';
import { Words } from '../editor/History';
import { named } from '../shell/notice';
import { Control } from './controls';
import type { Card, Shown, TapControl } from './model';
import type { WeekLine } from './week';

export interface MetricCardProps {
  card: Card;
  shown: Shown;
  /** True once the day's answer was touched: the marks of what was logged no longer apply. */
  touched: boolean;
  week: WeekLine;
  onChange: (answer: Answer) => void;
  /** The card's id on the page; the Log's is 'card-' and the metric's id. */
  id?: string;
  /** The metric's menu, at the top right: the Log's has Edit; the preview has none. */
  menu?: ReactNode;
  /** A +1 metric on the Log: its taps not written yet, and what +1 and Undo +1 do. The preview's +1 adds to its box. */
  tapping?: TapControl;
  /** Its colour as CSS, in place of the metric's: the preview's, for a category not saved yet. */
  color?: string;
  /** On a paused day: what to say ("Paused until 5 Jan"), and Resume while the pause covers today. */
  paused?: { text: string; resume?: () => void };
  /** On a skipped day with nothing logged: what to say, and Ask again for its own skip (step 5.11b). */
  skipped?: { text: string; askAgain?: () => void };
  /** The metrics that come after this one, still to answer: each a "Next: Journal" that goes to its card. */
  next?: readonly { id: string; name: string; go: () => void }[];
}

export function MetricCard({
  card,
  shown,
  touched,
  week,
  onChange,
  id,
  menu,
  tapping,
  color,
  paused,
  skipped,
  next,
}: MetricCardProps) {
  const m = card.def.metric;
  const mark = markKey(touched ? [] : card.reading.marks);
  const keptFrom = !touched && card.reading.kind === 'last' ? card.reading.from : null;
  return (
    <div
      className={'metric' + (paused ? ' is-paused' : '')}
      id={id}
      style={color ? { '--cat': color } : metricVars(card.def)}
    >
      <div className="top">
        <div>
          <div className="namerow">
            <div className="name" data-user-text>
              <Icon name={m.icon} />
              {m.name}
            </div>
            <ImportantMark on={isImportant(card.def)} />
          </div>
          {m.hint ? (
            <div className="hint" data-user-text>
              {m.hint}
            </div>
          ) : null}
        </div>
        {menu}
      </div>
      {paused ? (
        <div className="pausedline">
          <span className="statemark">{paused.text}</span>
          {paused.resume ? (
            <button
              className="textbtn"
              type="button"
              aria-label={t('pause.resumeLabel', { name: m.name })}
              onClick={paused.resume}
            >
              {t('pause.resume')}
            </button>
          ) : null}
        </div>
      ) : null}
      {skipped ? (
        <div className="pausedline">
          <span className="statemark">{skipped.text}</span>
          {skipped.askAgain ? (
            <button
              className="textbtn"
              type="button"
              aria-label={t('log.askAgainLabel', { name: m.name })}
              onClick={skipped.askAgain}
            >
              {t('log.askAgain')}
            </button>
          ) : null}
        </div>
      ) : null}
      {/* The control and what is said about its value stay together: one cell in compact rows. */}
      <div className="answer">
        <Control card={card} shown={shown} onChange={onChange} tapping={tapping} />
        {mark ? <div className="hint mark">{t(mark)}</div> : null}
        {keptFrom ? <div className="hint mark">{t('log.keptFrom', { date: shortDate(keptFrom) })}</div> : null}
      </div>
      {next?.length ? (
        <div className="nextline">
          {next.map((n) => (
            <button
              key={n.id}
              type="button"
              className="textbtn"
              title={t('log.nextHint', { name: n.name })}
              onClick={n.go}
            >
              <Words pieces={named('log.next', n.name)} />
            </button>
          ))}
        </div>
      ) : null}
      <div className="weekline" id={id ? 'week-' + m.id : undefined}>
        <span>{week.text}</span>
        {week.meter ? <ProgressBar meter={week.meter} /> : null}
      </div>
    </div>
  );
}

/** What a card says about its logged value: unreadable first, since nothing else about it can be known. */
function markKey(marks: readonly ReadingMark[]): string | null {
  if (marks.includes('unreadable')) return 'log.unreadable';
  if (marks.includes('other_version')) return 'log.otherVersion';
  if (marks.includes('out_of_range')) return 'log.outOfRange';
  return null;
}
