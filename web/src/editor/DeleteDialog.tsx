// The question before deleting a metric or a category with something logged (ADR 0025), in one sheet: what goes, in
// numbers, the day it is erased and where to restore it until then; "Archive instead", which stands out (not for what is
// archived already); the export; and its name, typed as shown: only then does Delete work, by its button or by Enter.
// The repository refuses a delete without the name too. Once deleted, a message gives the erase day, with Undo
// (restore). The chains it hides are named ("Journal after Coffee", step 5.12): they come back with a restore.
import { useId, useState, type ReactNode } from 'react';
import { hasDataFiles } from '../backup/files';
import { DEFS } from '../data';
import { t } from '../i18n';
import type { UiIconName } from '../icons/interface';
import { UiIcon } from '../icons/UiIcon';
import { Button } from '../parts/Button';
import { Field } from '../parts/Field';
import { Sheet } from '../parts/Sheet';
import { isNameTyped } from '../repository/lifecycle';
import type { DeleteSummary } from '../repository/types';
import { dayWords } from '../settings/held';
import { exportNow } from '../settings/YourData';
import { named } from '../shell/notice';
import type { Piece } from './entries';
import { changeCategoryNow, changeNow, dayErased } from './lifecycle';
import { closeEditor, type DeleteOpen } from './open';
import { Words } from './Words';

/** How many names to list before "…". */
const NAMES_SHOWN = 4;

/** What goes, counted: "5 metrics, 640 values and 12 +1 taps on 134 days". */
export function whatGoes(s: DeleteSummary, category: boolean): string {
  const logged = [
    s.values || !s.taps ? t('deleting.values', { count: s.values }) : '',
    s.taps ? t('deleting.taps', { count: s.taps }) : '',
  ].filter(Boolean);
  const amounts = t('deleting.on', {
    logged: logged.join(t('common.and')),
    days: t('deleting.days', { count: s.days }),
  });
  return category ? t('deleting.metrics', { count: s.metrics }) + ', ' + amounts : amounts;
}

/** The live chains with one of `ids` at either end, in words: "Journal after Coffee, Tea after Journal". */
function chainsOf(ids: readonly string[]): Piece[] {
  const defs = [...(DEFS?.metrics ?? []), ...(DEFS?.deleted.map((d) => d.def) ?? [])];
  const nameOf = (id: string) => defs.find((d) => d.metric.id === id)?.metric.name ?? '';
  const going = new Set(ids);
  return defs
    .flatMap((d) => d.chains.filter((c) => c.deleted_at === null))
    .filter((c) => going.has(c.metric_id) || going.has(c.after_metric_id))
    .flatMap((c, i): Piece[] => [
      ...(i ? [{ text: ', ' }] : []),
      ...chainWords(nameOf(c.metric_id), nameOf(c.after_metric_id)),
    ]);
}

/** "Journal after Coffee": both names the user's own, the words between in the page's language. */
function chainWords(name: string, cue: string): Piece[] {
  const [A, B] = ['{{name}}', '{{cue}}'];
  const words = t('deleting.chainItem', { name: A, cue: B });
  const out: Piece[] = [];
  let rest = words;
  while (rest) {
    const at = [rest.indexOf(A), rest.indexOf(B)].filter((i) => i >= 0);
    const first = at.length ? Math.min(...at) : -1;
    if (first < 0) {
      out.push({ text: rest });
      break;
    }
    if (first > 0) out.push({ text: rest.slice(0, first) });
    const isName = rest.startsWith(A, first);
    out.push({ text: isName ? name : cue, user: true });
    rest = rest.slice(first + (isName ? A : B).length);
  }
  return out;
}

export function DeleteDialog({ open }: { open: DeleteOpen }) {
  const { target, name, archived, summary, options } = open;
  const category = 'category' in target;
  const form = useId();
  const [typed, setTyped] = useState('');
  const [exported, setExported] = useState('');
  const day = dayWords(dayErased());
  const ok = isNameTyped(typed, name);

  const def = 'metric' in target ? DEFS?.metrics.find((d) => d.metric.id === target.metric) : undefined;
  const categoryId = 'category' in target ? target.category : '';
  const act = (action: 'archive' | 'delete') => {
    closeEditor();
    const typedName = action === 'delete' ? typed : undefined;
    const how = { focus: true, ...options };
    void (def ? changeNow(def, action, how, typedName) : changeCategoryNow(categoryId, action, how, typedName));
  };

  const names = summary.names.slice(0, NAMES_SHOWN).join(', ') + (summary.names.length > NAMES_SHOWN ? ', …' : '');
  const chains = chainsOf(
    def
      ? [def.metric.id]
      : (DEFS?.metrics.filter((d) => d.metric.category_id === categoryId) ?? []).map((d) => d.metric.id),
  );
  return (
    <Sheet
      title={<Words pieces={named(category ? 'deleting.titleCategory' : 'deleting.title', name)} />}
      sub={t('deleting.restoreUntil', { day })}
      onClose={closeEditor}
      foot={
        <>
          {exported ? <p role="status">{exported}</p> : null}
          {hasDataFiles() ? (
            <Button className="at-start" icon="download" onClick={() => void exportNow('json').then(setExported)}>
              {t('deleting.export')}
            </Button>
          ) : null}
          <Button kind="danger" type="submit" form={form} disabled={!ok}>
            {t('common.delete')}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="deleting"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) act('delete');
        }}
      >
        <ul>
          <Goes icon="chart-column" more={category && names ? <span data-user-text>{names}</span> : null}>
            {whatGoes(summary, category)}
          </Goes>
          <Goes icon="crosshair">{t(category ? 'deleting.theirRows' : 'deleting.itsRows')}</Goes>
          {summary.lists ? <Goes icon="list">{t('deleting.lists', { count: summary.lists })}</Goes> : null}
          {summary.chains ? (
            <Goes icon="corner-down-right" more={chains.length ? <Words pieces={chains} /> : null}>
              {t('deleting.chains', { count: summary.chains })}
            </Goes>
          ) : null}
          <Goes icon="calendar-days">{t('deleting.erased', { day })}</Goes>
        </ul>
        {category ? <p className="hint">{t('deleting.moveFirst')}</p> : null}
        {archived ? null : (
          <div className="instead">
            <UiIcon name="archive" />
            <div>
              <b>{t('deleting.archiveInstead')}</b>
              <span>{t(category ? 'deleting.archiveCategoryHint' : 'deleting.archiveHint')}</span>
            </div>
            <Button onClick={() => act('archive')}>{t('lifecycle.archive')}</Button>
          </div>
        )}
        <Field
          label={
            <Words
              pieces={named(category ? 'deleting.typeCategory' : 'deleting.type', name, { count: summary.metrics })}
            />
          }
          value={typed}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setTyped(e.currentTarget.value)}
        />
      </form>
    </Sheet>
  );
}

/** One of the things that go, or what becomes of them. `more`: whose they are, under it. */
const Goes = ({ icon, more, children }: { icon: UiIconName; more?: ReactNode; children: ReactNode }) => (
  <li>
    <UiIcon name={icon} />
    <div>
      {children}
      {more ? <span className="hint">{more}</span> : null}
    </div>
  </li>
);
