// "Deleted" in Settings (step 5.9b): a card for each deleted category with the metrics deleted with it under it, then the
// metrics deleted on their own, and a card with the year goals, each with the day it is erased for good and Restore. Restoring
// a category brings back exactly the metrics deleted with it; one of them restored alone comes back in "Other", and the rest
// still goes. Erasing needs nothing here: deleting asked for it (ADR 0019).
import type { CSSProperties } from 'react';
import { CatDot } from '../components/CatDot';
import { categoryOfId, catVars, DEFS, deletedYearGoals, metricVars } from '../data';
import { changeCategoryNow, changeNow } from '../editor/lifecycle';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import { Empty } from '../parts/surfaces';
import type { DeletedCategory, DeletedMetric, DeletedYearGoal } from '../repository/types';
import { changeNow as changeGoalNow } from '../timeline/goals/edit/acts';
import { lookOf } from '../timeline/goals/shown';
import { useStore } from '../useStore';
import { localDayOf } from '../util';
import { dayMonth, dayWords } from './held';
import { BackButton, CardHead, namedBy, Row } from './Row';

/** When it goes for good, or when it was deleted for a row that never asked. */
const whenText = (deletedAt: string, eraseDueAt: string | null) =>
  eraseDueAt
    ? t('lifecycle.erasedOn', { day: dayMonth(localDayOf(eraseDueAt)) })
    : t('lifecycle.deletedOn', { day: dayWords(localDayOf(deletedAt)) });

/** The focus back on Restore, once an Undo has deleted it again. */
const back = (row: string) => () => document.getElementById(row)?.querySelector<HTMLElement>('[data-state]')?.focus();

export function Deleted() {
  useStore();
  const deleted = DEFS?.deleted ?? [];
  const categories = DEFS?.deletedCategories ?? [];
  const goals = deletedYearGoals();
  if (!deleted.length && !categories.length && !goals.length)
    return <Empty icon="trash">{t('settings.deleted.none')}</Empty>;
  const withACategory = new Set(categories.flatMap((c) => c.metrics));
  const alone = deleted.filter((d) => !withACategory.has(d.def.metric.id));
  return (
    <>
      <div className="set-cats" id="setting-deleted">
        {categories.map((c) => (
          <DeletedCategoryCard
            key={c.category.id}
            gone={c}
            metrics={c.metrics.flatMap((id) => deleted.find((d) => d.def.metric.id === id) ?? [])}
          />
        ))}
        {alone.length ? (
          <ul className="surface set-rows">
            {alone.map((gone) => (
              <DeletedRow key={gone.def.metric.id} gone={gone} />
            ))}
          </ul>
        ) : null}
        {goals.length ? <DeletedGoals goals={goals} /> : null}
      </div>
      {deleted.length || categories.length ? <p className="hint">{t('lifecycle.deletedHelp')}</p> : null}
    </>
  );
}

function DeletedGoals({ goals }: { goals: readonly DeletedYearGoal[] }) {
  const head = 'set-delgoals';
  return (
    <section className="surface set-rows set-cat" {...namedBy(head)}>
      <CardHead
        id={head}
        mark={<UiIcon name="flag" />}
        name={t('settings.deleted.goals')}
        own={false}
        count={goals.length}
        line={t('settings.deleted.goalsHelp')}
      />
      <ul>
        {goals.map(({ goal, deletedAt, eraseDueAt }) => {
          const { id, name, icon } = goal.goal;
          const row = 'set-goal-' + id;
          return (
            <Row
              key={id}
              id={row}
              style={{ '--cat': lookOf(goal).color } as CSSProperties}
              mark={icon ? <Icon name={icon} /> : <UiIcon name="flag" />}
              name={name}
              line={whenText(deletedAt, eraseDueAt)}
            >
              <BackButton
                action="restore"
                label={t('lifecycle.restoreLabel', { name })}
                onClick={() => void changeGoalNow(id, 'restore', { name, focusAfterUndo: back(row) })}
              />
            </Row>
          );
        })}
      </ul>
    </section>
  );
}

function DeletedCategoryCard({ gone, metrics }: { gone: DeletedCategory; metrics: readonly DeletedMetric[] }) {
  const { id, name } = gone.category;
  const head = 'set-delcat-' + id;
  return (
    <section
      className="surface set-rows set-cat"
      data-moves={'card-' + head}
      style={catVars(categoryOfId(id))}
      {...namedBy(head)}
    >
      <CardHead
        id={head}
        mark={<CatDot />}
        name={name}
        own
        count={metrics.length}
        line={whenText(gone.deletedAt, gone.eraseDueAt)}
      >
        <BackButton
          action="restore"
          label={t('lifecycle.category.restoreLabel', { name })}
          onClick={() => void changeCategoryNow(id, 'restore', { focus: true, focusAfterUndo: back(head) })}
        />
      </CardHead>
      {metrics.length ? <p className="hint">{t('lifecycle.restoreAlone')}</p> : null}
      <ul>
        {metrics.map((d) => (
          <DeletedRow key={d.def.metric.id} gone={d} />
        ))}
      </ul>
    </section>
  );
}

function DeletedRow({ gone }: { gone: DeletedMetric }) {
  const { def } = gone;
  const { id, name, icon } = def.metric;
  const row = 'set-metric-' + id;
  return (
    <Row
      id={row}
      style={metricVars(def)}
      mark={<Icon name={icon} />}
      name={name}
      line={whenText(gone.deletedAt, gone.eraseDueAt)}
    >
      <BackButton
        action="restore"
        label={t('lifecycle.restoreLabel', { name })}
        onClick={() => void changeNow(def, 'restore', { focus: true, focusAfterUndo: back(row) })}
      />
    </Row>
  );
}
