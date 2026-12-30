// The step Save: the goal's own card as it will be, on made-up progress, to be pressed and written in as on the page, which
// stores nothing (trial.ts); its icon, chosen by the name; why, if there is something to say; and whether it goes to the
// Timeline once it is reached. What is wrong in an earlier step is said at the end, with the way there.
import { useRef, useState } from 'react';
import { Field, inputId, SwitchField, TextBox } from '../../../editor/fields';
import { IconField } from '../../../editor/IconField';
import type { Step } from '../../../editor/steps';
import { entriesOf } from '../../../goals/done';
import { progressOf } from '../../../goals/progress';
import { t } from '../../../i18n';
import { UiIcon } from '../../../icons/UiIcon';
import { MAX_TEXT } from '../../../model/limits';
import type { Day } from '../../../model/types';
import { useLive } from '../../../motion';
import { Button } from '../../../parts/Button';
import type { YearGoal } from '../../../repository/types';
import { fmtDate } from '../../../util';
import { tagLabel } from '../../tags';
import { amountText } from '../amounts';
import { useSessionState, WrittenIn } from '../desk';
import { answerWord } from '../GoalAnswer';
import { GoalCard } from '../GoalCard';
import { inSentence } from '../say';
import { lookOf } from '../shown';
import { iconOf, tagOf } from './form';
import type { StepProps } from './step';
import { trialOf } from './trial';

/** Something still in the way of saving, in words, and the step to put it right on. */
export interface Blocker {
  step: Step;
  text: string;
}

interface SaveProps extends StepProps {
  blockers: readonly Blocker[];
  onGo: (step: Step) => void;
}

export function SaveStep({ form, change, problems, today, goal, blockers, onGo }: SaveProps) {
  // How it is measured and its days are of the steps before, so what is tried here holds until one of them is open again.
  const [tried] = useState(goal);
  const tag = tagOf(form);
  const icon = iconOf(form);
  return (
    <>
      {tried ? <TryCard made={tried} now={goal ?? tried} today={today} /> : null}
      {blockers.length ? (
        <section className="surface cr-details cr-before" aria-labelledby="mk-before">
          <h3 id="mk-before">{t('goalMaker.before')}</h3>
          <ul>
            {blockers.map((b) => (
              <li key={b.step + b.text} className="cr-blocker">
                <span>{b.text}</span>
                <Button onClick={() => onGo(b.step)}>
                  {t('editor.save.fix', { step: t('goalMaker.step.' + b.step) })}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="surface cr-details" aria-label={t('editor.save.looks')}>
        <div>
          <IconField name={form.name} value={icon} onChange={(to) => change({ icon: to })} problems={problems} />
          {icon !== null && form.icon === undefined ? <p className="hint">{t('goalMaker.iconHint')}</p> : null}
        </div>
        <Field
          field="why"
          label={
            <>
              {t('goalMaker.why')} <span className="mk-optional">{t('goalMaker.optional')}</span>
            </>
          }
          problems={problems}
          className="mk-why"
        >
          <TextBox
            field="why"
            value={form.why}
            onChange={(why) => change({ why })}
            problems={problems}
            maxLength={MAX_TEXT}
            placeholder={whyHolder(goal ?? tried)}
            userText
          />
        </Field>
      </section>
      <section className="surface cr-details mk-timeline" aria-labelledby={inputId('on_timeline') + '-label'}>
        <UiIcon name="milestone" />
        <SwitchField
          field="on_timeline"
          on={form.onTimeline}
          label={t('goalMaker.timeline')}
          hint={tag === null ? t('goalMaker.timelineHint') : t('goalMaker.timelineTag', { tag: tagLabel(tag) })}
          onChange={(onTimeline) => change({ onTimeline })}
        />
      </section>
    </>
  );
}

/** Why it is wanted is read when it ends: the box names that month. */
const whyHolder = (goal: YearGoal | null): string =>
  goal?.goal.last_day
    ? t('goalMaker.whyHolder', { month: fmtDate(goal.goal.last_day, { month: 'long' }) })
    : t('goalMaker.whyHolderNoEnd');

// ------------------------------------------------------------ the card to try

/** `made` is the goal it starts from, and `now` the same with the icon and the words it has by now. */
function TryCard({ made, now, today }: { made: YearGoal; now: YearGoal; today: Day }) {
  const [written, setWritten] = useState<YearGoal | null>(null);
  const [trial] = useState(() => trialOf(made, today, (goal) => setWritten(goal)));
  const { icon, name, why, on_timeline } = now.goal;
  const [shown, setShown] = useState<{ from: YearGoal; now: YearGoal; goal: YearGoal } | null>(null);
  const from = written ?? trial.first;
  let goal = shown?.goal;
  if (!goal || shown!.from !== from || shown!.now !== now) {
    goal = { ...from, tag: now.tag, goal: { ...from.goal, icon, name, why, on_timeline } };
    setShown({ from, now, goal });
  }
  const place = useRef<HTMLDivElement>(null);
  useLive(place);
  return (
    <WrittenIn value={trial.session}>
      <section className="cr-preview mk-try" aria-labelledby="ed-heading" ref={place}>
        <Card goal={goal} day={trial.day} />
        <p className="hint">{trySaid(trial.first, trial.day)}</p>
      </section>
    </WrittenIn>
  );
}

function Card({ goal, day }: { goal: YearGoal; day: Day }) {
  const { open, taps } = useSessionState();
  return <GoalCard goal={goal} today={day} open={open} taps={taps[goal.goal.id] ?? 0} {...lookOf(goal)} />;
}

/** What the card is, and what to press in it: "An example with 4 books. Press +1 to try it." */
function trySaid(goal: YearGoal, day: Day): string {
  const word = answerWord(goal, day);
  const { now } = progressOf(goal);
  if (word === null) return now ? t('goalMaker.tryItems', { count: now }) : t('goalMaker.tryItem');
  if (!now || !goal.entries.length) return t('goalMaker.tryEmpty', { word });
  const n =
    goal.goal.kind === 'average'
      ? t('goalMaker.results', { count: entriesOf(goal).length })
      : now === 1
        ? inSentence(goal.goal, now)
        : amountText(goal.goal, now);
  return t('goalMaker.try', { n, word });
}
