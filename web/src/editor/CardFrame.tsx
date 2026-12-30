// The card that edits something, a metric or a year goal, in the dialog of every form (FormFrame.tsx): a line for each part of
// it, with what it is now or, once changed, before and after. A line opens that part alone, with the way back to it, and
// nothing is saved until the end. What it holds is each one's own (EditCard.tsx, timeline/goals/edit/).
import { useEffect, useRef, type ReactNode } from 'react';
import { Named } from '../components/Named';
import { t } from '../i18n';
import type { UiIconName } from '../icons/interface';
import { Button } from '../parts/Button';
import { OpenRow, StillRow } from '../parts/OpenRow';
import type { FieldLine, Piece } from './entries';
import { FormFrame, HEADING, type FramePage } from './FormFrame';
import { BeforeAfter, Words } from './Words';

const rowId = (part: string) => 'edit-' + part;

interface CardFrameProps {
  /** Its name, as it was when it opened. */
  name: string;
  /** Said whole, however long it is. */
  whole?: boolean;
  /** The part that is open alone, and its heading; null while every line is in view. */
  part: { id: string; heading: string } | null;
  /** From the part that is open to the lines. */
  onBack: () => void;
  onClose: () => void;
  onEscape: () => void;
  /** Why it couldn't be saved. */
  failed: string;
  /** How many lines change. */
  changed: number;
  saving: boolean;
  onSave: () => void;
  children: ReactNode;
  over?: FramePage | null;
  message?: ReactNode;
}

export function CardFrame(p: CardFrameProps) {
  const { part } = p;
  /** The line that opened the part on screen: the focus goes back to it. */
  const from = useRef<string | null>(null);
  useEffect(() => {
    if (part) from.current = part.id;
  });
  return (
    <FormFrame
      title={<Named text={t('editor.card.title', { name: p.name })} names={[p.name]} />}
      named
      whole={p.whole}
      place={part ? 1 : 0}
      heading={part?.heading ?? t('editor.card.all')}
      headingClass={part ? undefined : 'vh'}
      first={HEADING}
      landsOn={() => (part || from.current === null ? null : rowId(from.current))}
      onClose={p.onClose}
      onEscape={p.onEscape}
      over={p.over}
      message={p.message}
      foot={
        <>
          {p.failed ? (
            <div className="ed-problem" role="alert">
              {p.failed}
            </div>
          ) : null}
          {part ? (
            <>
              <Button kind="line" onClick={p.onBack}>
                {t('editor.back')}
              </Button>
              <p className="hint">{t('editor.card.foot')}</p>
            </>
          ) : (
            <>
              <Button kind="line" onClick={p.onClose}>
                {t('editor.discard.action')}
              </Button>
              <Button kind="main" saving={p.saving} disabled={!p.changed} onClick={p.onSave}>
                {p.saving
                  ? t('common.saving')
                  : p.changed
                    ? t('editor.card.save', { count: p.changed })
                    : t('common.save')}
              </Button>
            </>
          )}
        </>
      }
    >
      {p.children}
    </FormFrame>
  );
}

interface CardLineProps {
  part: string;
  icon: UiIconName;
  name: string;
  /** What is wrong in it, in words. */
  problems: readonly string[];
  /** What changes, field by field; none when nothing does. */
  lines?: readonly FieldLine[];
  /** A field that is the line's whole subject, said with no name of its own. */
  isWhole: (field: string) => boolean;
  /** Said in place of what changes, while that can't be said yet. */
  waits?: string | null;
  now: readonly Piece[];
  /** Null for a line that only says something: what it holds can't be changed, or not on its own. */
  onOpen: (() => void) | null;
}

/** A line of the card: under its name, what is wrong in it, else what changes, before and after, else what it is now. */
export function CardLine({ part, icon, name, problems, lines, isWhole, waits = null, now, onOpen }: CardLineProps) {
  const said = problems.length ? (
    problems.map((text) => (
      <span key={text} className="ed-problem">
        {text}
      </span>
    ))
  ) : lines ? (
    lines.map((l) => (
      <span key={l.field} className="card-change">
        {isWhole(l.field) ? null : l.label + ': '}
        <BeforeAfter line={l} was={t('editor.card.was')} is={t('editor.card.is')} />
      </span>
    ))
  ) : (
    <span>{waits ?? <Words pieces={now} />}</span>
  );
  if (!onOpen)
    return (
      <StillRow icon={icon} name={name}>
        {said}
      </StillRow>
    );
  return (
    <OpenRow
      id={rowId(part)}
      icon={icon}
      name={name}
      data-changed={!!lines || waits !== null || undefined}
      onClick={onOpen}
    >
      {said}
    </OpenRow>
  );
}
