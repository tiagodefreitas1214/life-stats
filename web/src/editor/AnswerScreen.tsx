// The step Answer: how will you answer each day? Four cards, each with a small still drawing of what is pressed on the
// Log. The chosen one's details are in one card under them (AnswerDetails.tsx), and under that the Log's own row, to
// try: it opens, moves and is pressed as it will, and stores nothing.
import { useMemo, useState } from 'react';
import { glassPath } from '../components/glass';
import { t } from '../i18n';
import { levelsOn, versionOn, type MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import type { Day } from '../model/types';
import { AnswerDetails } from './AnswerDetails';
import { FieldProblems } from './fields';
import { ANSWERS, draftOfForm, newForm, type AnswerKind, type Form } from './form';
import { previewOf } from './preview';
import type { ScreenProps } from './screen';
import { TryRow } from './TryRow';

/** The metric to try while what is typed doesn't make one yet: the same answer as it starts. */
function startingDef({ name, answer, icon }: Pick<Form, 'name' | 'answer' | 'icon'>, today: Day): MetricDef | null {
  const called = name.trim() || t('editor.answer.' + answer);
  const { draft } = draftOfForm({ ...newForm(called, today), answer, answerPicked: true, icon });
  return draft ? previewOf(draft, today).def : null;
}

/** What two metrics answered alike have in common: with another one, what was tried no longer fits. */
function measureOf(def: MetricDef, day: Day): string {
  const v = versionOn(def, day);
  const levels = levelsOn(def, day).map((l) => l.id);
  return v ? [v.type, v.min, v.max, v.step, v.input, v.increment, v.when_blank, ...levels].join() : '';
}

export interface AnswerProps extends ScreenProps {
  /** The metric as it would be saved, or null while something in it is wrong. */
  def: MetricDef | null;
  log: MetricLog;
  /** Its colour as CSS, for a category not saved yet. */
  color?: string;
}

export function AnswerScreen({ form, change, problems, today, edit, def, log, color }: AnswerProps) {
  /** The row to try, open or not: it stays so when what is typed draws another. */
  const [opened, setOpened] = useState(false);
  const { name, answer, icon } = form;
  const starting = useMemo(() => startingDef({ name, answer, icon }, today), [name, answer, icon, today]);
  const shown = form.answerPicked ? (def ?? starting) : null;
  return (
    <>
      <div>
        <div className="cr-answers" role="radiogroup" aria-labelledby="ed-heading">
          {ANSWERS.map((kind) => (
            <label key={kind} className="cr-answer">
              <input
                type="radio"
                name="ed-answer"
                value={kind}
                checked={form.answerPicked && answer === kind}
                onChange={() => change({ answer: kind, answerPicked: true })}
              />
              <AnswerDrawing kind={kind} />
              <b>{t('editor.answer.' + kind)}</b> <span>{t('editor.answer.' + kind + 'Hint')}</span>
            </label>
          ))}
        </div>
        <FieldProblems field="answer" problems={problems} />
      </div>
      {form.answerPicked ? <AnswerDetails key={answer} {...{ form, change, problems, edit }} /> : null}
      {shown ? (
        <section className="cr-group" aria-labelledby="cr-try">
          <h3 id="cr-try">{t('editor.answer.try')}</h3>
          <TryRow
            key={def ? measureOf(def, today) : answer}
            def={shown}
            today={today}
            log={log}
            color={color}
            opened={opened}
            onOpened={setOpened}
          />
        </section>
      ) : null}
    </>
  );
}

/** What is pressed on the Log for each answer, still and small: a tick, a number between − and +, a bar, three levels. */
function AnswerDrawing({ kind }: { kind: AnswerKind }) {
  return (
    <svg className="cr-drawing" viewBox="0 0 76 36" aria-hidden="true">
      {kind === 'bool' ? (
        <>
          <circle className="full" cx="18" cy="18" r="17" />
          <path className="on" d="m11 18.5 5 5 9.5-10" />
        </>
      ) : null}
      {kind === 'number' ? (
        <>
          <circle className="soft" cx="11" cy="18" r="11" />
          <path className="ink" d="M7 18h8" />
          <text x="38" y="23.5">
            45
          </text>
          <circle className="soft" cx="65" cy="18" r="11" />
          <path className="ink" d="M61 18h8M65 14v8" />
        </>
      ) : null}
      {kind === 'scale' ? (
        <>
          <path className="track" d="M2.5 18h71" />
          <path className="line" d="M2.5 18h47" />
          <circle className="full" cx="50" cy="18" r="8" />
        </>
      ) : null}
      {kind === 'level'
        ? [0, 0.5, 1].map((full, i) => (
            <g key={full} transform={`translate(${10 + i * 23} 18)`}>
              <path className="full" d={glassPath(0, 0, 8.5, full)} />
              <circle className="ring" r="8.5" />
            </g>
          ))
        : null}
    </svg>
  );
}
