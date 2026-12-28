// A list, new or to edit: its name, then every metric, the chosen ones first and in their order, which is the one the Log
// shows them in within each category. A chosen one is moved by dragging its handle, or with the arrow keys on it.
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArchivedMark } from '../components/ArchivedMark';
import { useDragOrder } from '../components/useDragOrder';
import { groupedDefs, listsOf, metricVars } from '../data';
import { useFormSheet } from '../editor/useFormSheet';
import { t } from '../i18n';
import { drawMoving } from '../motion';
import { Icon } from '../icons/Icon';
import { MAX_NAME } from '../metrics/validate';
import { Button } from '../parts/Button';
import { TickLine } from '../parts/choices';
import { Field } from '../parts/Field';
import { Sheet } from '../parts/Sheet';
import type { ListDraft } from '../repository/lists';
import { PlaceHandle } from './DragHandle';
import { focusRow } from './focusRow';
import { saveList } from './lists';

/** `ids` with `id` taken to just before `before` (null: to the end). */
function put(ids: readonly string[], id: string, before: string | null): string[] {
  const rest = ids.filter((x) => x !== id);
  const at = before === null ? -1 : rest.indexOf(before);
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}

/** Without an `id`, a new list. */
export function ListSheet({ id }: { id: string | null }) {
  const form = useId();
  const [first] = useState<ListDraft | undefined>(() => {
    if (!id) return { name: '', metrics: [] };
    const def = listsOf().find((l) => l.list.id === id);
    return def && { name: def.list.name, metrics: def.metrics };
  });
  const [draft, setDraft] = useState<ListDraft>(first ?? { name: '', metrics: [] });
  const typed = !!first && JSON.stringify(draft) !== JSON.stringify(first);
  const { saving, problem, clearProblem, close, save } = useFormSheet(typed);
  const setMetrics = (metrics: string[]) => {
    clearProblem();
    drawMoving(() => setDraft((d) => ({ ...d, metrics })));
  };
  const drag = useDragOrder('listed', (metric, drop) => setMetrics(put(draft.metrics, metric, drop.before)));

  // A line that goes to another place is taken out of the page and put back, which takes the focus from it.
  const list = useRef<HTMLUListElement>(null);
  const moved = useRef<{ metric: string; control: string } | null>(null);
  useLayoutEffect(() => {
    if (!moved.current) return;
    const { metric, control } = moved.current;
    moved.current = null;
    list.current
      ?.querySelector<HTMLElement>(`[data-metric="${CSS.escape(metric)}"] ${control}`)
      ?.focus({ preventScroll: true });
  }, [draft.metrics]);

  if (!first) return null;
  const all = groupedDefs().flatMap((g) => g.metrics);
  const chosen = draft.metrics.flatMap((m) => all.find((d) => d.metric.id === m) ?? []);
  const others = all.filter((d) => !draft.metrics.includes(d.metric.id));
  const tick = (metric: string, on: boolean) => {
    moved.current = { metric, control: 'input' };
    setMetrics(on ? [...draft.metrics, metric] : draft.metrics.filter((m) => m !== metric));
  };
  /** To this place among the chosen, from 0. */
  const moveTo = (metric: string, place: number) => {
    const rest = draft.metrics.filter((m) => m !== metric);
    moved.current = { metric, control: '.draghandle' };
    setMetrics(put(draft.metrics, metric, rest[place] ?? null));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(
      () => saveList(id, draft),
      (saved) => focusRow('set-list-' + saved.list.id),
    );
  };
  return (
    <Sheet
      title={t(id ? 'settings.lists.editTitle' : 'settings.lists.newTitle')}
      onClose={() => void close()}
      foot={
        <Button kind="main" type="submit" form={form} saving={saving}>
          {t('common.save')}
        </Button>
      }
    >
      <form id={form} className="categoryform" onSubmit={submit}>
        <Field
          label={t('settings.lists.name')}
          value={draft.name}
          maxLength={MAX_NAME}
          problem={problem}
          autoComplete="off"
          data-user-text
          data-first={id ? undefined : ''}
          onChange={(e) => {
            const name = e.currentTarget.value;
            clearProblem();
            setDraft((d) => ({ ...d, name }));
          }}
        />
        <fieldset className="listed">
          <legend>{t('settings.lists.metrics')}</legend>
          <ul ref={list}>
            {[...chosen, ...others].map((d, i) => {
              const { id: metric, name, icon } = d.metric;
              const on = i < chosen.length;
              return (
                <li
                  key={metric}
                  data-metric={metric}
                  data-moves={'listed-' + metric}
                  style={metricVars(d)}
                  {...(on ? { 'data-drag-row': 'listed', 'data-id': metric, 'data-group': 'all' } : {})}
                >
                  <TickLine on={on} onChange={(now) => tick(metric, now)}>
                    <Icon name={icon} />
                    <span data-user-text>{name}</span> <ArchivedMark def={d} />
                  </TickLine>
                  {on && chosen.length > 1 ? (
                    <PlaceHandle
                      props={drag(metric)}
                      name={name}
                      place={i}
                      count={chosen.length}
                      onMove={(place) => moveTo(metric, place)}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {all.length ? null : <p className="hint">{t('settings.lists.noMetrics')}</p>}
        </fieldset>
      </form>
    </Sheet>
  );
}
