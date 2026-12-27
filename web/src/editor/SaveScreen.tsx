// The step Save of a new metric: the Log's own row for it as it would be saved, on a made-up day when it has a goal, and
// its line of Stats in words; then what is already filled in, each thing in a card: a day with nothing logged, the
// category and the icon, "Important", and what most metrics never need behind "Colour, first day and more". A mistake
// left in another step is said at the end, with the way there.
import { colorVar, isColor } from '../colors';
import { categoryColor, nextSlotColor } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { Button } from '../parts/Button';
import { BlankDayCard } from './BlankDayCard';
import { CategoryField } from './CategoryField';
import { ColorField } from './ColorField';
import { FieldProblems } from './fields';
import { Fold } from './Fold';
import { onMadeUpDay } from './goalLook';
import { IconField } from './IconField';
import { ImportantField } from './ImportantField';
import { MORE_FIELDS, MoreFields } from './MoreFields';
import { goalLine, statsLine } from './preview';
import type { ScreenProps } from './screen';
import { TryRow } from './TryRow';

/** Something still in the way of saving, in words, and the screen to fix it on. */
export interface Blocker {
  screen: 1 | 2 | 3;
  text: string;
}

interface SaveProps extends ScreenProps {
  def: MetricDef | null;
  warnings: readonly string[];
  blockers: readonly Blocker[];
  onGo: (screen: 1 | 2 | 3) => void;
}

/** Nothing is logged for a new metric. */
const NO_LOG = new Map();

export function SaveScreen({ form, change, problems, today, def, warnings, blockers, onGo, ...rest }: SaveProps) {
  const made = form.newCategory && form.categoryId === form.newCategory.id ? form.newCategory : null;
  // A category not saved yet has no place in the store: its own colour, or the one its place will give it.
  const madeColor = made ? (isColor(made.color) ? colorVar(made.color) : nextSlotColor()) : null;
  const asked = { form, change, problems, today, ...rest };
  return (
    <>
      <Preview def={def} today={today} color={madeColor && def && !isColor(def.metric.color) ? madeColor : undefined} />
      <BlankDayCard {...asked} def={def} />
      <section className="surface cr-details" aria-labelledby="cr-looks">
        <h3 id="cr-looks">{t('editor.save.looks')}</h3>
        <CategoryField form={form} change={change} problems={problems} />
        <IconField name={form.name} value={form.icon} onChange={(icon) => change({ icon })} problems={problems} />
      </section>
      <ImportantField form={form} change={change} self={null} />
      <Fold fields={['color', ...MORE_FIELDS]} label={t('editor.save.more')} problems={problems} card>
        <ColorField
          value={form.color}
          onChange={(color) => change({ color })}
          categoryColor={madeColor ?? categoryColor(form.categoryId)}
          problems={problems}
        />
        <MoreFields form={form} change={change} problems={problems} today={today} self={null} />
      </Fold>

      {blockers.length || warnings.length ? (
        <section className="surface cr-details cr-before" aria-labelledby="cr-before">
          <h3 id="cr-before">{t('editor.save.before')}</h3>
          <ul>
            {blockers.map((b) => (
              <li key={b.screen + b.text} className="cr-blocker">
                <span>{b.text}</span>
                <Button onClick={() => onGo(b.screen)}>
                  {t('editor.save.fix', { step: t('editor.step.' + b.screen) })}
                </Button>
              </li>
            ))}
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <FieldProblems field="save" problems={problems} />
    </>
  );
}

/**
 * The metric's row, to press and move, and its line of Stats. With a goal it is on the made-up day of the step Goal,
 * still to answer, so the ring shows what it is for.
 */
function Preview({ def, today, color }: { def: MetricDef | null; today: Day; color?: string }) {
  if (!def)
    return (
      <section className="cr-preview" aria-label={t('editor.save.preview')}>
        <p className="hint">{t('editor.save.noPreview')}</p>
      </section>
    );
  const made = onMadeUpDay(def, today);
  const row = made
    ? { def: made.def, today: made.day, log: new Map([...made.log].filter(([day]) => day !== made.day)) }
    : { def, today };
  return (
    <section className="cr-preview" aria-label={t('editor.save.preview')}>
      <TryRow {...row} color={color} />
      <p className="hint">
        {statsLine(def, NO_LOG, today)} · {goalLine(def, today)}
      </p>
    </section>
  );
}
