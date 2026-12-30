// The card that edits a year goal (docs/specs/design/goals.md, "Changing a goal, and its end"), in the frame of the one that
// edits a metric (editor/CardFrame.tsx): a line for each thing that can change, with what it holds now or, once changed, before
// and after, and each opens the creator's own fields of it. Under them, how it is measured, which doesn't change, and the rest
// of its menu. Nothing is saved until the end, and what is refused is the Repository's to say (make/form.ts).
import { useEffect, useState, type ReactNode } from 'react';
import { ColorChoice } from '../../../components/ColorChoice';
import { goalReading, repository, today as todayOf } from '../../../data';
import { CardFrame, CardLine } from '../../../editor/CardFrame';
import { Field, inputId, TextBox } from '../../../editor/fields';
import { IconField } from '../../../editor/IconField';
import { problemOf } from '../../../editor/say';
import { actsUnder, type GoalAct } from '../../../goals/acts';
import { t } from '../../../i18n';
import { MAX_NAME } from '../../../metrics/validate';
import { ask, discardTyped } from '../../../parts/ask';
import { OpenRows, StillRow } from '../../../parts/OpenRow';
import { useOver } from '../../../parts/useOver';
import type { YearGoal } from '../../../repository/types';
import { NoticeBar } from '../../../shell/NoticeBar';
import { useStore } from '../../../useStore';
import { tagColor } from '../../tags';
import { useTagPages } from '../../TagPages';
import { setGoalUnsaved } from '../../unsaved';
import { FirstDay, LastDay, Reminders } from '../make/DateStep';
import { TagField, TimelineField, WhyField } from '../make/fields';
import { canRemind, formOf, madeOf, tagOf, type GoalForm } from '../make/form';
import type { StepProps } from '../make/step';
import {
  isKept,
  isWhole,
  linesByPart,
  measureSaid,
  nowSaid,
  PART_ICONS,
  partOf,
  PARTS,
  partsShown,
  touchedParts,
  withoutParts,
  type Part,
} from './card';
import { eventOf } from './acts';
import { ActButtons } from './GoalMenu';
import { NumberPart } from './NumberPart';

interface GoalEditorProps {
  goal: YearGoal;
  onClose: () => void;
  onSaved: (goal: YearGoal) => void;
  /** One of the rest of its menu was pressed, and what was typed may go. */
  onAct: (act: GoalAct) => void;
}

export function GoalEditor({ goal, onClose, onSaved, onAct }: GoalEditorProps) {
  useStore(); // a tag, or the day, can change while it is open
  const today = todayOf();
  const { group } = goalReading(goal);
  const [opened] = useState(() => ({ name: goal.goal.name, form: formOf(goal) }));
  const [form, setForm] = useState(opened.form);
  const [part, setPart] = useState<Part | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');

  const { draft, goal: made, problems } = madeOf(form, today, goal);
  const wrong = new Set([...problems.keys()].map(partOf));
  // The parts with a mistake as they were, so the others still say what changes.
  const now = made ?? madeOf(withoutParts(form, opened.form, wrong), today, goal).goal ?? goal;
  const lines = linesByPart(goal, now, today);
  const touched = touchedParts(form, opened.form);
  const waits = (p: Part) => wrong.has(p) && touched.includes(p);
  const changed = PARTS.filter((p) => lines.has(p) || waits(p));
  const shown = partsShown(form);

  // ---------------------------------------------------------- moving about
  const change: StepProps['change'] = (to) => {
    setForm((was) => (typeof to === 'function' ? to(was) : { ...was, ...to }));
    setFailed('');
  };
  const tags = useTagPages({
    several: false,
    selected: [tagOf(form) ?? []].flat(),
    onChange: ([tag = null]) => change({ tag }),
  });
  const typed = changed.length > 0 || tags.typed;
  useEffect(() => {
    setGoalUnsaved(typed);
    return () => setGoalUnsaved(false);
  }, [typed]);
  const mayDiscard = async (question = discardTyped()) => !saving && (!typed || (await ask(question)));
  const close = async () => {
    if (await mayDiscard()) onClose();
  };
  const back = () => setPart(null);
  const page = tags.shown;
  const escape = part ? back : () => void close();
  useOver(page ? page.onBack : escape);

  /** What leaves the card: with changes not saved, it asks first whether to leave them. */
  const leaveTo = async (act: GoalAct) => {
    const { name } = goal.goal;
    const question = {
      title: t('editor.save.unsavedTitle'),
      text: t('editor.save.unsavedText', { name }),
      names: [name],
      action: t(UNSAVED[act]!),
      safe: t('editor.discard.keep'),
    };
    if (await mayDiscard(question)) onAct(act);
  };

  const save = async () => {
    const [field] = problems.keys();
    if (field !== undefined) {
      setPart(partOf(field));
      // Once that part is drawn.
      setTimeout(() => document.getElementById(inputId(field))?.focus());
      return;
    }
    setSaving(true);
    try {
      onSaved(await repository().editYearGoal(goal.goal.id, draft));
    } catch (e) {
      setSaving(false);
      setFailed(problemOf(e));
    }
  };

  const isReached = group === 'reached';
  const nameOf = (p: Part) => t('goalEdit.part.' + (p === 'number' && form.kind === 'checklist' ? 'items' : p));
  return (
    <CardFrame
      name={opened.name}
      whole
      part={part && { id: part, heading: nameOf(part) }}
      onBack={back}
      onClose={() => void close()}
      onEscape={escape}
      failed={failed}
      changed={changed.length}
      saving={saving}
      onSave={() => void save()}
      over={page}
      message={page ? <NoticeBar inSheet /> : undefined}
    >
      {part ? (
        partShown(part)
      ) : (
        <>
          <OpenRows>
            {PARTS.filter((p) => shown.includes(p) || lines.has(p)).map((p) => (
              <CardLine
                key={p}
                part={p}
                icon={PART_ICONS[p]}
                name={nameOf(p)}
                problems={[...problems].flatMap(([field, said]) => (partOf(field) === p ? said : []))}
                lines={lines.get(p)}
                isWhole={isWhole}
                now={nowSaid(p, now, today)}
                onOpen={isKept(p, group, goal) || !shown.includes(p) ? null : () => setPart(p)}
              />
            ))}
            <StillRow icon="hash" name={t('goalEdit.measured')}>
              <span>{measureSaid(goal)}</span>
            </StillRow>
          </OpenRows>
          {isReached ? <p className="hint">{t(form.kind === 'once' ? 'goalEdit.keptDays' : 'goalEdit.kept')}</p> : null}
          <div className="cr-question-ways">
            <ActButtons acts={actsUnder(group, !!eventOf(goal.goal.id))} onPress={(act) => void leaveTo(act)} />
          </div>
        </>
      )}
    </CardFrame>
  );

  /** One part of the form alone, as the creator asks it. */
  function partShown(p: Part): ReactNode {
    const props = { form, change, problems };
    switch (p) {
      case 'name':
        return (
          <section className="surface cr-details">
            <Field field="name" label={t('goalEdit.part.name')} problems={problems}>
              <TextBox
                field="name"
                value={form.name}
                onChange={(name) => change({ name })}
                problems={problems}
                maxLength={MAX_NAME}
                userText
                onEnter={back}
              />
            </Field>
          </section>
        );
      case 'number':
        return <NumberPart {...props} goal={goal} isReached={isReached} />;
      case 'dates':
        return (
          <section className="surface cr-details">
            <FirstDay {...props} today={today} />
            <LastDay {...props} today={today} label={t('goalEdit.lastDay')} isShown />
          </section>
        );
      case 'reminders':
        return canRemind(form) ? <Reminders {...props} today={today} goal={now} /> : null;
      case 'looks':
        return <Looks {...props} onAllTags={tags.open} />;
      case 'why':
        return (
          <section className="surface cr-details">
            <WhyField {...props} goal={now} quiet />
          </section>
        );
      case 'timeline':
        return <TimelineField {...props} label={isReached ? t('goalEdit.showOnTimeline') : undefined} />;
    }
  }
}

/** What leaves the card with changes not saved is called. */
const UNSAVED: Readonly<Partial<Record<GoalAct, string>>> = {
  history: 'editor.save.historyUnsaved',
  again: 'goalEdit.unsaved.again',
  see_event: 'goalEdit.unsaved.see_event',
  abandon: 'goalEdit.unsaved.abandon',
  delete: 'editor.save.deleteUnsaved',
};

/** Its tag, its icon and its colour, which is its tag's while it has none of its own. */
function Looks({
  form,
  change,
  problems,
  onAllTags,
}: Pick<StepProps, 'change' | 'problems'> & { form: GoalForm; onAllTags: () => void }) {
  return (
    <section className="surface cr-details">
      <TagField {...{ form, change }} onAll={onAllTags} />
      <IconField name={form.name} value={form.icon ?? null} onChange={(icon) => change({ icon })} problems={problems} />
      <ColorChoice
        name="ed-color"
        legend={t('goalEdit.field.color')}
        value={form.color}
        onChange={(color) => change({ color })}
        none={{ label: t('goalEdit.colorOfTag'), color: tagColor(tagOf(form)) }}
      />
    </section>
  );
}
