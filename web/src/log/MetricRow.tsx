// One metric's row on the Log (design/log.md, "Answering on the Log"): how its goal is going, or its last days, in the
// place at its start; its name, which opens its menu, and before its end the "⋯" that opens it too; under it how its
// goal goes in words, on one line or on as many as they need; and at its end the button that answers it. What the
// button opens is a sunken box across the row, under all that, which stays where it was (KeepTop.tsx), one row at a
// time. Under it, only where there is something to do besides: Resume on a paused day, Ask again on a skipped one, and
// "Next: Journal" once it is answered. It never says that it wasn't answered. While it is open, its name closes it (its
// "⋯" still opens the menu), and so do Esc and the button at its end, storing nothing; Enter and Ctrl+S are its Done.
// It draws what it is given, so the Log (from the store and the session) and the creator's preview (from a definition
// not saved yet) show the same row.
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { ImportantMark } from '../components/ImportantMark';
import { GoalRing, ringSign, SmallDrawing } from '../components/Ring';
import { metricVars } from '../data';
import { Words } from '../editor/Words';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { isImportant } from '../metrics/defs';
import type { ReadingMark } from '../metrics/reading';
import { Button } from '../parts/Button';
import { useMenu, type MenuItem } from '../parts/Menu';
import { named } from '../shell/notice';
import { finePointer, shortDate } from '../util';
import { RowEnd, RowPanel, type AnswerProps, type RowActs, type TapControl } from './answers';
import { KeepTop } from './KeepTop';
import { lineText, type RowLine } from './line';
import { howAnswered, type Card, type Shown } from './model';
import { FIRST } from './showCard';

export interface MetricRowProps {
  card: Card;
  shown: Shown;
  /** True once the day's answer was touched: the marks of what was logged no longer apply. */
  touched: boolean;
  /** Its ring and the line under its name; null leaves only the answer, for the creator's "try it". */
  line: RowLine | null;
  /** Whether it is open: one row at a time, so whoever draws the rows knows. */
  open: boolean;
  /** Something is stored for the day. */
  clearable: boolean;
  /** What its controls ask for. */
  acts: RowActs;
  /** The user's usual values, for an amount that is typed. */
  quick?: readonly number[];
  /** The row's id on the page; the Log's is 'card-' and the metric's id. */
  id?: string;
  /** What the metric's menu offers, worked out as it opens; without it there is none. */
  menu?: () => readonly MenuItem[];
  /** Open it in Stats, by its ring or its small drawing; without it they are only drawings. */
  onStats?: () => void;
  /** A +1 metric on the Log: its taps not written yet, and what +1 does. */
  tapping?: TapControl;
  /** Its colour as CSS, in place of the metric's: the preview's, for a category not saved yet. */
  color?: string;
  /** On a paused day: what to say ("Paused until 5 Jan"), and Resume while the pause covers today. */
  paused?: { text: string; resume?: () => void };
  /** On a skipped day with nothing logged: what to say, and Ask again for its own skip (step 5.11b). */
  skipped?: { text: string; askAgain?: () => void };
  /** How it is answered, under the user's first yes or no. */
  help?: string;
  /** The metrics that come after this one, still to answer: each a "Next: Journal" that goes to its row. */
  next?: readonly { id: string; name: string; go: () => void }[];
}

export function MetricRow(p: MetricRowProps) {
  const { card, shown, touched, line, open, acts, paused, skipped, next } = p;
  const m = card.def.metric;
  const root = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  /** The row was closed from inside it, or answered with one press: the focus goes back to its button. */
  const refocus = useRef(false);
  const how = howAnswered(card);
  const mark = markKey(touched ? [] : card.reading.marks);
  const keptFrom = !touched && card.reading.kind === 'last' ? card.reading.from : null;

  const wasOpen = useRef(open);
  useEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    if (!open) return;
    // With a mouse or a keyboard the control is ready to use. A finger gets no keyboard over the page unasked.
    if (finePointer()) root.current?.querySelector<HTMLElement>(FIRST)?.focus({ preventScroll: true });
    root.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open]);
  useEffect(() => {
    if (!refocus.current || open) return;
    refocus.current = false;
    const row = root.current;
    const opener =
      row?.querySelector<HTMLElement>('.answer [aria-expanded]') ?? row?.querySelector<HTMLElement>('.answer button');
    opener?.focus({ preventScroll: true });
  });

  /** From inside the row, whatever closes it gives the focus back to its button. */
  const inside =
    <A extends unknown[]>(act: (...args: A) => void) =>
    (...args: A) => {
      refocus.current = true;
      act(...args);
    };
  const close = inside(acts.close);
  const answers: AnswerProps = {
    card,
    how,
    shown,
    touched,
    open,
    clearable: p.clearable,
    tapping: p.tapping,
    acts: {
      open: acts.open,
      change: acts.change,
      close,
      done: inside(acts.done),
      // A tick or two words answer a closed row, where the focus stays or its button takes it.
      pick: how === 'tick' || how === 'tap' ? acts.pick : inside(acts.pick),
      clear: inside(acts.clear),
    },
  };
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault(); // not the dialog's around a preview
      e.stopPropagation();
      close();
    } else if (
      (e.key === 'Enter' && e.target instanceof HTMLInputElement) ||
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')
    ) {
      e.preventDefault();
      answers.acts.done();
    }
  };

  const name = (
    <>
      <span className="name" data-user-text data-name="">
        {m.name}
      </span>
      <ImportantMark on={isImportant(card.def)} />
    </>
  );
  const ring = line && 'ring' in line.place ? line.place.ring : null;
  const state = paused?.text ?? skipped?.text ?? (mark && t(mark));
  const says = line ? (
    <Line line={line} instead={state} from={keptFrom && t('row.from', { date: shortDate(keptFrom) })} />
  ) : null;
  const menu = useMenu(
    p.menu && line
      ? {
          label: t('log.menu', { name: m.name }),
          title: {
            mark: <RowDrawing line={line} icon={m.icon} />,
            name: m.name,
            own: true,
            line: state ?? lineText(line),
            about: m.hint,
          },
          items: p.menu,
        }
      : undefined,
    words,
  );
  return (
    <div
      ref={root}
      className={'metric' + (paused ? ' is-paused' : '') + (open ? ' is-open' : '') + (p.menu ? ' has-menu' : '')}
      data-how={how}
      id={p.id}
      data-moves={p.id}
      style={p.color ? { '--cat': p.color } : metricVars(card.def)}
      onKeyDown={keys}
    >
      <KeepTop open={open} row={root} />
      {line ? (
        <>
          <Place line={line} def={card.def} onStats={p.onStats} />
          <div className="words" ref={words}>
            {open ? (
              <button type="button" className="namebtn" title={t('row.closeNamed', { metric: m.name })} onClick={close}>
                {name}
              </button>
            ) : (
              (menu.name(name) ?? <div className="namebtn">{name}</div>)
            )}
            {says}
          </div>
          {p.menu ? <span className="dots">{menu.dots(open)}</span> : null}
        </>
      ) : null}
      <div className="answer">
        <RowEnd {...answers} />
      </div>
      {open ? (
        <div className="metric-panel openbox">
          {m.hint ? (
            <p className="question" data-user-text>
              {m.hint}
            </p>
          ) : null}
          {mark ? <p className="hint">{t(mark)}</p> : null}
          {keptFrom ? (
            <p className="hint">
              {t(how === 'bar' || how === 'typed' ? 'row.keepFromDone' : 'row.keepFrom', { date: shortDate(keptFrom) })}
            </p>
          ) : null}
          <RowPanel {...answers} quick={p.quick ?? []} ring={ring} />
        </div>
      ) : null}
      {p.help ? <p className="metric-help hint">{p.help}</p> : null}
      {paused?.resume || skipped?.askAgain || next?.length ? (
        <div className="metric-more">
          {paused?.resume ? (
            <Button icon="circle-play" aria-label={t('pause.resumeLabel', { name: m.name })} onClick={paused.resume}>
              {t('pause.resume')}
            </Button>
          ) : null}
          {skipped?.askAgain ? (
            <Button aria-label={t('log.askAgainLabel', { name: m.name })} onClick={skipped.askAgain}>
              {t('log.askAgain')}
            </Button>
          ) : null}
          {next?.map((n) => (
            <Button key={n.id} icon="corner-down-right" title={t('log.nextHint', { name: n.name })} onClick={n.go}>
              <span>
                <Words pieces={named('log.next', n.name)} />
              </span>
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** How its goal goes, as the ring, or the last days of a metric without one. */
export const RowDrawing = ({ line: { place }, icon }: { line: RowLine; icon: string | null }) =>
  'ring' in place ? <GoalRing ring={place.ring} icon={icon} /> : <SmallDrawing days={place.days} icon={icon} />;

/** The ring, or the last days of a metric without a goal: pressed on the Log, it opens the metric in Stats. */
function Place({ line, def, onStats }: { line: RowLine; def: Card['def']; onStats?: () => void }) {
  const { name, icon } = def.metric;
  const drawn = <RowDrawing line={line} icon={icon} />;
  if (!onStats) return <div className="place">{drawn}</div>;
  const label = t('row.inStats', { name });
  return (
    <button type="button" className="place" aria-label={label} title={label} onClick={onStats}>
      {drawn}
    </button>
  );
}

/**
 * The line under the name, whole: where there is less room it goes on below, and the state's word is never split. While
 * the row is open it keeps the room of a second line (styles/log-rows.css), so nothing moves as its numbers change. `instead` is
 * what a paused or a skipped day says, or a value logged another way, in place of the numbers.
 */
function Line({ line, instead, from }: { line: RowLine; instead?: string | null; from?: string | null }) {
  const { state, past, word, text, change } = line;
  if (instead)
    return (
      <p className="line">
        <span className="line-main ring-status" data-state={state ?? undefined}>
          {state ? <UiIcon name={ringSign(state, past)} lead /> : null}
          {word ? (
            <>
              <span className="line-state">{word}</span>
              {' · '}
            </>
          ) : null}
          {instead}
        </span>
      </p>
    );
  const besides = from ? [from, ...line.besides] : line.besides;
  if (!text.length && !word && !besides.length) return null;
  return (
    <p className="line">
      <span className="line-main ring-status" data-state={state ?? undefined}>
        {state ? <UiIcon name={ringSign(state, past)} lead /> : null}
        <Words pieces={text} />
        {text.length && (change || word) ? ', ' : null}
        {change ? (
          <span className="line-state">
            <UiIcon name={change.up ? 'arrow-up' : 'arrow-down'} />
            <span className="vh">{t(change.up ? 'row.up' : 'row.down')} </span>
            {change.text}
          </span>
        ) : null}
        {change && word ? ' ' : null}
        {word ? <span className="line-state">{word}</span> : null}
      </span>
      {besides.length ? (
        <span className="line-besides">
          <span className="line-dot"> · </span>
          {besides.join(' · ')}
        </span>
      ) : null}
    </p>
  );
}

/** What a row says about its logged value: unreadable first, since nothing else about it can be known. */
function markKey(marks: readonly ReadingMark[]): string | null {
  if (marks.includes('unreadable')) return 'log.unreadable';
  if (marks.includes('other_version')) return 'log.otherVersion';
  if (marks.includes('out_of_range')) return 'log.outOfRange';
  return null;
}
