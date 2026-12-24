// "Lists" in Settings → Metrics (step 5.9c): each list with how many metrics it holds, ↑ ↓, Edit and Delete (at once,
// with Undo in the message), then "+ New list". A list's form, in place: its name, a box per metric (archived ones too,
// marked), and the ticked ones in their order with ↑ ↓; saved whole, in one transaction. Nothing here changes a metric.
// A save, a move or an Undo puts the focus back on the button that did it.
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArchivedMark } from '../components/ArchivedMark';
import { DEFS, groupedDefs, listsOf } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { Icon } from '../icons/Icon';
import { MAX_NAME } from '../metrics/validate';
import type { ListDef, ListDraft } from '../repository/lists';
import { useStore } from '../useStore';
import { deleteListNow, problemOf, saveList } from './lists';
import { moveListBy } from './moves';

/**
 * Where the focus should go once React has drawn: a row's button, or a form's ↑ ↓, the first of `selectors` found
 * (kept a second at most, so a row drawn much later never takes it).
 */
let wanted: { selectors: string[]; until: number } | null = null;

function focusOn(...selectors: string[]) {
  wanted = { selectors, until: performance.now() + 1000 };
  requestAnimationFrame(applyFocus);
}

function applyFocus() {
  if (!wanted) return;
  if (performance.now() > wanted.until) {
    wanted = null;
    return;
  }
  const button = wanted.selectors.map((s) => document.querySelector<HTMLButtonElement>(s)).find((b) => b !== null);
  if (!button) return;
  wanted = null;
  button.focus();
}

/** A list's row's button by what it does (`edit`, `-1`, `1`), else its first that works. */
const rowButton = (id: string, which: string): string[] => [
  `#set-list-${CSS.escape(id)} [data-list="${which}"]:not(:disabled)`,
  `#set-list-${CSS.escape(id)} button:not(:disabled)`,
];

const nameOf = (id: string) => DEFS?.metrics.find((d) => d.metric.id === id)?.metric.name ?? '';

export function ListsSetting() {
  useStore();
  const lists = listsOf();
  const [editing, setEditing] = useState<string | null>(null); // a list's id, or 'new'
  const [failed, setFailed] = useState('');
  useEffect(applyFocus);
  const done = (id: string | null, back: string) => {
    setEditing(null);
    focusOn(...(id ? rowButton(id, 'edit') : [back]));
  };
  return (
    <div className="setting" id="setting-lists">
      <div className="sethead">
        <b>{t('settings.lists.label')}</b>
        <span className="hint">{t('settings.lists.help')}</span>
      </div>
      {lists.length ? null : <div className="hint">{t('settings.lists.none')}</div>}
      {lists.length ? (
        <div className="metriclist">
          <ul>
            {lists.map((l, i) =>
              editing === l.list.id ? (
                <li key={l.list.id} className="listform-row">
                  <ListForm
                    id={l.list.id}
                    initial={{ name: l.list.name, metrics: l.metrics }}
                    legend={t('settings.lists.editTitle', { name: l.list.name })}
                    onDone={(saved) => done(saved ?? l.list.id, '')}
                  />
                </li>
              ) : (
                <ListRow
                  key={l.list.id}
                  def={l}
                  first={i === 0}
                  last={i === lists.length - 1}
                  onEdit={() => setEditing(l.list.id)}
                  onFailed={setFailed}
                />
              ),
            )}
          </ul>
        </div>
      ) : null}
      {failed ? (
        <div className="ed-problem" role="alert">
          {failed}
        </div>
      ) : null}
      {editing === 'new' ? (
        <ListForm
          id={null}
          initial={{ name: '', metrics: [] }}
          legend={t('settings.lists.newTitle')}
          onDone={(saved) => done(saved, '#new-list')}
        />
      ) : (
        <div className="setbtns">
          <button className="textbtn" type="button" id="new-list" disabled={!DEFS} onClick={() => setEditing('new')}>
            <UiIcon name="plus" lead />
            {t('settings.lists.new')}
          </button>
        </div>
      )}
    </div>
  );
}

function ListRow(props: {
  def: ListDef;
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onFailed: (message: string) => void;
}) {
  const { def, first, last, onEdit, onFailed } = props;
  const { id, name } = def.list;
  const names = def.metrics.map(nameOf).filter(Boolean).join(', ');
  const move = (by: -1 | 1) => {
    onFailed('');
    moveListBy(id, by)
      .then(() => focusOn(...rowButton(id, String(by))))
      .catch((e: unknown) => onFailed(problemOf(e)));
  };
  return (
    <li id={'set-list-' + id}>
      <div className="grow">
        <b data-user-text>{name}</b>
        <span className="hint">
          {t('settings.lists.count', { count: def.metrics.length })}
          {names ? ': ' : ''}
          <span data-user-text>{names}</span>
        </span>
      </div>
      <span className="metricbtns">
        <button
          className="iconbtn"
          type="button"
          data-list="-1"
          aria-label={t('settings.lists.up', { name })}
          title={t('settings.lists.up', { name })}
          disabled={first}
          onClick={() => move(-1)}
        >
          <UiIcon name="arrow-up" />
        </button>
        <button
          className="iconbtn"
          type="button"
          data-list="1"
          aria-label={t('settings.lists.down', { name })}
          title={t('settings.lists.down', { name })}
          disabled={last}
          onClick={() => move(1)}
        >
          <UiIcon name="arrow-down" />
        </button>
        <button
          className="textbtn"
          type="button"
          data-list="edit"
          aria-label={t('settings.lists.editLabel', { name })}
          onClick={onEdit}
        >
          {t('common.edit')}
        </button>
        <button
          className="textbtn danger"
          type="button"
          data-list="delete"
          aria-label={t('settings.lists.deleteLabel', { name })}
          onClick={() => void deleteListNow(def, () => focusOn(...rowButton(id, 'edit')))}
        >
          {t('common.delete')}
        </button>
      </span>
    </li>
  );
}

/** A list's name and metrics, in place: Save (or Enter in the name) writes them whole, Cancel (or Escape) leaves them. */
function ListForm(props: {
  id: string | null;
  initial: ListDraft;
  legend: string;
  onDone: (saved: string | null) => void;
}) {
  const { id, initial, legend, onDone } = props;
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(applyFocus);
  const field = 'list-name-' + (id ?? 'new');
  const change = (next: ListDraft) => {
    setProblem('');
    setDraft(next);
  };
  const toggle = (metric: string, on: boolean) =>
    change({
      ...draft,
      metrics: on ? [...draft.metrics, metric] : draft.metrics.filter((m) => m !== metric),
    });
  const shift = (metric: string, by: -1 | 1) => {
    const i = draft.metrics.indexOf(metric);
    const j = i + by;
    if (i < 0 || j < 0 || j >= draft.metrics.length) return;
    const metrics = [...draft.metrics];
    [metrics[i], metrics[j]] = [metrics[j]!, metrics[i]!];
    change({ ...draft, metrics });
    // The row moved: the focus stays on the button pressed, or the other one once it can't go further.
    const order = `#${CSS.escape(field)}-order [data-metric="${CSS.escape(metric)}"]`;
    focusOn(`${order}[data-by="${by}"]:not(:disabled)`, `${order}[data-by="${-by}"]`);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    saveList(id, draft)
      .then((saved) => onDone(saved.list.id))
      .catch((err: unknown) => {
        setSaving(false);
        setProblem(problemOf(err));
      });
  };
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    onDone(null);
  };
  return (
    <form className="catform listform" onSubmit={submit} onKeyDown={escape} aria-label={legend}>
      <div className="ed-field">
        <label htmlFor={field}>{t('settings.lists.name')}</label>
        <input
          className="text"
          id={field}
          type="text"
          value={draft.name}
          maxLength={MAX_NAME}
          data-user-text
          autoFocus
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? field + '-problem' : undefined}
          onChange={(e) => change({ ...draft, name: e.currentTarget.value })}
        />
      </div>
      <fieldset className="ed-field listpick">
        <legend>{t('settings.lists.metrics')}</legend>
        {groupedDefs().map((g) => (
          <div key={g.cat.key} className="listpick-cat">
            <div className="hint" data-user-text={g.cat.own || undefined}>
              {g.cat.label}
            </div>
            {g.metrics.map((d) => (
              <label key={d.metric.id} className="listpick-item">
                <input
                  type="checkbox"
                  checked={draft.metrics.includes(d.metric.id)}
                  onChange={(e) => toggle(d.metric.id, e.currentTarget.checked)}
                />
                <Icon name={d.metric.icon} />
                <span data-user-text>{d.metric.name}</span> <ArchivedMark def={d} />
              </label>
            ))}
          </div>
        ))}
      </fieldset>
      <div className="ed-field" id={field + '-order'}>
        <span className="label" id={field + '-order-label'}>
          {t('settings.lists.order')}
        </span>
        <span className="hint">
          {t(draft.metrics.length ? 'settings.lists.orderHint' : 'settings.lists.orderEmpty')}
        </span>
        {draft.metrics.length ? (
          <ol className="listorder" aria-labelledby={field + '-order-label'}>
            {draft.metrics.map((m, i) => {
              const name = nameOf(m);
              return (
                <li key={m}>
                  <span className="grow" data-user-text>
                    {name}
                  </span>
                  <button
                    className="iconbtn"
                    type="button"
                    data-metric={m}
                    data-by="-1"
                    aria-label={t('settings.lists.metricUp', { name })}
                    title={t('settings.lists.metricUp', { name })}
                    disabled={i === 0}
                    onClick={() => shift(m, -1)}
                  >
                    <UiIcon name="arrow-up" />
                  </button>
                  <button
                    className="iconbtn"
                    type="button"
                    data-metric={m}
                    data-by="1"
                    aria-label={t('settings.lists.metricDown', { name })}
                    title={t('settings.lists.metricDown', { name })}
                    disabled={i === draft.metrics.length - 1}
                    onClick={() => shift(m, 1)}
                  >
                    <UiIcon name="arrow-down" />
                  </button>
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
      {problem ? (
        <div className="ed-problem" id={field + '-problem'} role="alert">
          {problem}
        </div>
      ) : null}
      <div className="catform-buttons">
        <button className="primary" type="submit" disabled={saving}>
          {t('common.save')}
        </button>
        <button className="textbtn" type="button" onClick={() => onDone(null)}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
}
