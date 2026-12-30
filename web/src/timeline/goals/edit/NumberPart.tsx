// The line "Number" of the card that edits a goal, open: the number to reach and where it starts from, its unit and decimals, or
// the items of a list. How it is measured never changes, so it isn't asked again; and a reached goal keeps its number.
import { t } from '../../../i18n';
import { tickedOf } from '../../../goals/done';
import { isNumberKind } from '../../../goals/defs';
import type { YearGoal } from '../../../repository/types';
import { capital } from '../../../util';
import { DecimalsField, NumberBox, UnitBox, type FieldsProps } from '../make/fields';
import { ListFields } from '../make/ListFields';
import { leastSaid } from './card';

interface NumberPartProps extends FieldsProps {
  /** The goal as it is saved. */
  goal: YearGoal;
  isReached: boolean;
}

const WANTED = { sum: 'goalMaker.number', value: 'goalMaker.wanted', average: 'goalMaker.averageWanted' } as const;

export function NumberPart({ goal, isReached, ...props }: NumberPartProps) {
  const { form } = props;
  const { kind, start_value } = goal.goal;
  if (!isNumberKind(kind)) {
    const done = new Set(tickedOf(goal).map((item) => item.id));
    return (
      <section className="surface cr-details" aria-labelledby="ed-heading">
        <ListFields {...props} done={done} fixed={isReached} hint={t('goalEdit.listHint')} />
      </section>
    );
  }
  const isTime = form[kind].time !== null;
  const least = leastSaid(goal);
  const boxes = isReached ? 0 : kind === 'value' ? 2 : 1;
  return (
    <section className="surface cr-details" aria-labelledby="ed-heading">
      <div
        className={boxes + (isTime ? 0 : 1) > 1 ? 'cr-pair' + (boxes === 2 && !isTime ? ' is-three' : '') : undefined}
      >
        {boxes === 2 ? (
          <NumberBox
            {...props}
            kind={kind}
            field="start"
            label={t('goalEdit.started')}
            placeholder={start_value === null ? t('editor.answer.optional') : undefined}
          />
        ) : null}
        {boxes ? <NumberBox {...props} kind={kind} field="target" label={t(WANTED[kind])} /> : null}
        {isTime ? null : <UnitBox {...props} kind={kind} />}
      </div>
      {isReached ? (
        <p className="hint">{t('goalEdit.kept')}</p>
      ) : least ? (
        <p className="hint">{capital(least)}</p>
      ) : null}
      {isTime ? null : <DecimalsField {...props} kind={kind} />}
    </section>
  );
}
