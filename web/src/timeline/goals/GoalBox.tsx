// The box that opens in a goal's card, under its button (docs/specs/design/goals.md, "Writing in a goal"): "Add" or "Take
// away", a number between − and +, the user's own usual amounts, the day and a note, "Done", and what it will do. "I did it!"
// has its day and the words of the Timeline, and an item of a list its day and its note. The box of something already written
// is the same, with "Delete". What is typed or pressed only shows: the session keeps it, and stores it.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Piece } from '../../editor/entries';
import { Words } from '../../editor/Words';
import { daysToWrite, lastValue, stepped, usualAmounts } from '../../goals/box';
import { progressOf } from '../../goals/progress';
import { t, useLanguage } from '../../i18n';
import { UiIcon } from '../../icons/UiIcon';
import { MAX_TEXT, MAX_TITLE } from '../../model/limits';
import type { Day } from '../../model/types';
import { Done, Figure, NumberInput, Quick, StepButton } from '../../parts/Amount';
import { Button } from '../../parts/Button';
import { Calendar } from '../../parts/Calendar';
import { Field } from '../../parts/Field';
import { Popup } from '../../parts/Popup';
import type { YearGoal, YearGoalEffect, YearGoalStep } from '../../repository/types';
import { capital } from '../../util';
import { amountText, amountTyped, readAmount } from './amounts';
import { effectSaid, lastSaid } from './boxSay';
import { useSession } from './desk';
import { fullDay } from './say';
import { numberIn, stepIn, type Box, type NumberBox as NumberHeld, type OpenBox } from './session';

interface GoalBoxProps {
  goal: YearGoal;
  open: OpenBox;
  today: Day;
  /** "Done". */
  onDone: () => void;
}

export function GoalBox({ goal, open, today, onDone }: GoalBoxProps) {
  useLanguage();
  const { box } = open;
  const under = useId();
  const says = useWhatItDoes(goal, open, today);
  const problem = open.problem ?? says.refused;
  const root = useRef<HTMLDivElement>(null);
  // A long unit goes under its number where there is no room beside it, and both are centred there.
  useLayoutEffect(() => {
    const [number, unit] = ['.figure input', '.figure .unit'].map((s) => root.current?.querySelector<HTMLElement>(s));
    if (number && unit) unit.parentElement!.toggleAttribute('data-under', unit.offsetTop > number.offsetTop + 20);
  });
  return (
    <div className="goal-box openbox" ref={root}>
      {box.kind === 'done' ? (
        <DoneBox goal={goal} open={open} box={box} today={today} onDone={onDone} />
      ) : box.kind === 'item' ? (
        <ItemBox goal={goal} open={open} box={box} today={today} onDone={onDone} />
      ) : (
        <NumberBox goal={goal} open={open} box={box} today={today} onDone={onDone} under={under} />
      )}
      <div className="goal-will" id={under} role="status">
        {problem ? (
          <p className="field-problem">
            <UiIcon name="triangle-exclamation-point" lead />
            {problem}
          </p>
        ) : (
          says.words.map((words, i) => (
            <p key={i}>
              <Words pieces={words} />
            </p>
          ))
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ what it holds

interface PartProps<B extends Box> {
  goal: YearGoal;
  open: OpenBox;
  box: B;
  today: Day;
  onDone: () => void;
}

/** An amount, a value, a result or a whole total: a number, and when and how it was. */
function NumberBox({ goal: def, open, box, today, onDone, under }: PartProps<NumberHeld> & { under: string }) {
  const { changeBox } = useSession();
  const { goal } = def;
  const { name } = goal;
  const { on, saving } = open;
  const n = numberIn(def, box, on);
  const change = (part: Partial<NumberHeld>) => changeBox({ ...box, ...part } as NumberHeld);
  const step = (dir: 1 | -1) => (
    <StepButton dir={dir} name={name} onClick={() => change({ n: stepped(def, n, dir) })} />
  );
  const hint = box.kind === 'amount' && on === null && goal.kind === 'value' ? lastValue(def) : null;
  // A lower total only takes back: there is nothing to say of when, or how.
  const writes = box.kind === 'amount' || (n ?? 0) > (progressOf(def).now ?? 0);
  return (
    <>
      {box.kind === 'amount' && goal.kind === 'sum' ? (
        <div className="goal-ways" role="group" aria-label={t('yearGoals.ways')}>
          {([1, -1] as const).map((way) => (
            <Button key={way} aria-pressed={box.way === way} onClick={() => change({ way })}>
              {t(way > 0 ? 'yearGoals.wayAdd' : 'yearGoals.wayTake')}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="typed-row">
        {step(-1)}
        <Figure room={useRoom(amountTyped(goal, n ?? 0).length)} unit={goal.time_format ? null : goal.unit}>
          <NumberInput
            label={name}
            value={box.n}
            hint={hint}
            write={(value) => amountTyped(goal, value)}
            read={(typed) => readAmount(typed, goal)}
            onChange={(value) => change({ n: value })}
            letters={goal.time_format !== null}
            describedBy={under}
          />
        </Figure>
        {step(1)}
      </div>
      {box.kind === 'amount' ? (
        <Quick
          values={usualAmounts(def)}
          chosen={box.n}
          write={(value) => amountText(goal, value)}
          onPick={(value) => change({ n: value })}
        />
      ) : null}
      {writes ? (
        <div className="goal-when">
          <DayOf goal={def} day={box.day} today={today} onChange={(day) => change({ day })} />
          <NoteOf name={name} note={box.note} onChange={(note) => change({ note })} />
        </div>
      ) : null}
      <Ends open={open}>
        <Done
          label={
            n === null
              ? t('row.doneNamed', { metric: name })
              : t('row.doneWith', { answer: amountText(goal, box.kind === 'amount' ? box.way * n : n), metric: name })
          }
          onClick={onDone}
          saving={saving}
        />
      </Ends>
    </>
  );
}

/** What a box ends in: its button, and beside it "Delete" for what was already written. */
function Ends({ open: { on, saving }, children }: { open: OpenBox; children: ReactNode }) {
  const { removeInBox } = useSession();
  if (on === null) return children;
  return (
    <div className="row-ends">
      {children}
      <Button icon="trash" disabled={saving} onClick={() => void removeInBox()}>
        {t('common.delete')}
      </Button>
    </div>
  );
}

/** When an item of a list was done, and a note. */
function ItemBox({ goal, open, box, today, onDone }: PartProps<Box & { kind: 'item' }>) {
  const { changeBox } = useSession();
  const name = goal.items.find((i) => i.id === open.on)?.name ?? '';
  return (
    <>
      <div className="goal-when">
        <DayOf goal={goal} day={box.day} today={today} onChange={(day) => changeBox({ ...box, day })} />
        <NoteOf name={name} note={box.note} onChange={(note) => changeBox({ ...box, note })} />
      </div>
      <Done label={t('row.doneNamed', { metric: name })} onClick={onDone} saving={open.saving} />
    </>
  );
}

/** "I did it!": the day, what the Timeline will say, and the button; said already, "Done" and "Delete". */
function DoneBox({ goal: { goal }, goal: def, open, box, today, onDone }: PartProps<Box & { kind: 'done' }>) {
  const { changeBox } = useSession();
  const { on, saving } = open;
  return (
    <>
      <div className="goal-when">
        <DayOf goal={def} day={box.day} today={today} onChange={(day) => changeBox({ ...box, day })} />
      </div>
      {goal.on_timeline ? (
        <Field
          label={t('yearGoals.timelineSays')}
          value={box.words}
          maxLength={MAX_TITLE}
          autoComplete="off"
          data-user-text
          onChange={(e) => changeBox({ ...box, words: e.currentTarget.value })}
        />
      ) : null}
      <Ends open={open}>
        {on === null ? (
          <Button
            kind="calm"
            icon="check"
            className="row-done"
            aria-label={t('row.named', { word: t('yearGoals.didIt'), metric: goal.name })}
            onClick={onDone}
            saving={saving}
          >
            {t('yearGoals.didIt')}
          </Button>
        ) : (
          <Done label={t('row.doneNamed', { metric: goal.name })} onClick={onDone} saving={saving} />
        )}
      </Ends>
    </>
  );
}

/** The room of the longest number it has shown, so its frame never gets narrower as it is typed. */
function useRoom(letters: number): number {
  const [most, setMost] = useState(Math.max(3, letters));
  if (letters > most) setMost(letters);
  return Math.max(most, letters);
}

/** The day it was done, which opens the calendar of its term. */
function DayOf({ goal, day, today, onChange }: { goal: YearGoal; day: Day; today: Day; onChange: (day: Day) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const word = day === today ? t('log.today') : capital(fullDay(day, today));
  const { min, max } = daysToWrite(goal.goal, today);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn goal-day-pick"
        aria-label={t('yearGoals.onDayPressed', { day: word })}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <UiIcon name="calendar-days" />
        <span>{word}</span>
      </button>
      {open ? (
        <Popup opener={button} label={t('yearGoals.pickDay')} onClose={() => setOpen(false)}>
          <Calendar
            value={day}
            today={today}
            min={min}
            max={max}
            onPick={(picked) => {
              setOpen(false);
              onChange(picked);
            }}
          />
        </Popup>
      ) : null}
    </>
  );
}

/** A note, if there is something to say: a word with its pen until it is pressed, and then a line to write in. */
function NoteOf({ name, note, onChange }: { name: string; note: string; onChange: (note: string) => void }) {
  const [writing, setWriting] = useState(note !== '');
  const [pressed, setPressed] = useState(false);
  if (!writing)
    return (
      <button
        type="button"
        className="btn goal-note"
        onClick={() => {
          setPressed(true);
          setWriting(true);
        }}
      >
        <UiIcon name="square-pen" />
        <span>{t('yearGoals.note')}</span>
      </button>
    );
  return (
    <label className="goal-note">
      <UiIcon name="square-pen" />
      <input
        type="text"
        autoFocus={pressed}
        autoComplete="off"
        maxLength={MAX_TEXT}
        placeholder={t('yearGoals.note')}
        aria-label={t('yearGoals.noteOf', { name })}
        data-user-text
        value={note}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  );
}

// ------------------------------------------------------------ what it will do

/** What the planner answered of a step, with the goal it was asked of. */
interface Answer {
  goal: YearGoal;
  step: YearGoalStep;
  effect: YearGoalEffect | { refused: string };
}

/**
 * What "Done" would do, asked of the repository's planner each time what is in the box changes: the last answer wins, and
 * until it comes the one before stays, so nothing blinks as a number is typed.
 */
function useWhatItDoes(goal: YearGoal, { box, on }: OpenBox, today: Day): { words: Piece[][]; refused: string | null } {
  const { effectOf } = useSession();
  const [answer, setAnswer] = useState<Answer | null>(null);
  // Neither the note nor the words change what happens: writing them asks nothing.
  const step = box.kind === 'done' ? null : stepIn(goal, { ...box, note: '' }, on);
  const asked = step && JSON.stringify(step);
  const isSame = !step && box.kind === 'total' && box.n !== null;
  useEffect(() => {
    let wanted = true;
    void (async () => {
      const step = asked === null ? null : (JSON.parse(asked) as YearGoalStep);
      const effect = step && (await effectOf(goal.goal.id, step));
      if (!wanted) return;
      setAnswer(step && effect && { goal, step, effect });
    })();
    return () => {
      wanted = false;
    };
  }, [goal, asked, effectOf]);
  // In words only here, so they are in the page's language, whatever it was when it answered.
  if (!answer) {
    const last = isSame ? lastSaid(goal, today) : null;
    return { words: last ? [last] : [], refused: null };
  }
  const { effect } = answer;
  if ('refused' in effect) return { words: [], refused: effect.refused };
  return { words: effectSaid(answer.goal, answer.step, effect, today), refused: null };
}
