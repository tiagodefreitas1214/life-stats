// "What if you log nothing one day?", in a card of its own: the one question about a day with nothing logged (ADR 0023),
// on the step Save and among what can be edited.
import { Named } from '../components/Named';
import { t } from '../i18n';
import { noneLevelOn, type MetricDef } from '../metrics/defs';
import { Options } from '../parts/choices';
import { isDay } from '../parts/readDate';
import { daysInclusive } from '../util';
import { countsAs } from './blankWords';
import { FieldProblems } from './fields';
import { blankChoices, blankDay, isBlankDayChosen, liveLevels } from './form';
import type { ScreenProps } from './screen';

/**
 * What a day with nothing logged is, asked as one question: what the answer offers, each with what it means. Under them,
 * why it came chosen with "none at all", and how many past days a required metric that starts earlier asks for.
 */
export function BlankDayCard({ form, change, problems, def, today, edit }: ScreenProps & { def: MetricDef | null }) {
  const day = blankDay(form);
  // The first level is the one with the lowest score, wherever it stands on screen; its name is the user's.
  const level = form.answer === 'level' ? ((def && noneLevelOn(def, today)) ?? liveLevels(form)[0])?.name : undefined;
  const words = () => (level ? t('blankDay.quoted', { name: level }) : form.answer === 'bool' ? t('blankDay.no') : '0');
  const as = def ? countsAs(def, today) : words();
  const past = day === 'required' && !edit && isDay(form.firstDay) ? daysInclusive(form.firstDay, today) - 1 : 0;
  const chosen = isBlankDayChosen(form);
  return (
    <section className="surface cr-details cr-blank">
      <h3 id="ed-blank-title">{t('blankDay.title')}</h3>
      <Options
        labelledBy="ed-blank-title"
        describedBy={chosen ? 'ed-blank-why' : undefined}
        value={day}
        onChange={(blankPicked) => change({ blankPicked })}
        options={blankChoices(form).map((value) => ({
          value,
          name: (
            <Named text={t('blankDay.option.' + value, { as })} names={level && value === 'default' ? [level] : []} />
          ),
          line: t('blankDay.line.' + value),
        }))}
      />
      {chosen ? (
        <p id="ed-blank-why">
          <b>{t('blankDay.chosen')}</b> {t('blankDay.chosenWhy')}
        </p>
      ) : null}
      {past > 0 ? <p>{t('blankDay.asksPast', { count: past })}</p> : null}
      <FieldProblems field="blankDay" problems={problems} />
    </section>
  );
}
