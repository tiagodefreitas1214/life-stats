// The items of a checklist, one line each, for making one and for the card that edits it: Enter goes on to the next, several lines
// pasted are several items, and how many of them are asked for.
import { useEffect, useRef, type ClipboardEvent } from 'react';
import { FieldProblems, inputId, TextBox } from '../../../editor/fields';
import { ITEMS } from '../../../goals/validate';
import { t } from '../../../i18n';
import { UiIcon } from '../../../icons/UiIcon';
import { MAX_NAME } from '../../../metrics/validate';
import { Button, IconButton } from '../../../parts/Button';
import { Choice } from '../../../parts/choices';
import type { FieldsProps } from './fields';
import { newItem, withPasted, type GoalForm } from './form';

interface ListProps extends FieldsProps {
  /** The items already done, which stay in the list: only what was written in them can take that back. */
  done?: ReadonlySet<string>;
  /** How many are asked for can't be changed any more. */
  fixed?: boolean;
  hint: string;
}

export function ListFields({ form, change, problems, done, fixed = false, hint }: ListProps) {
  const { items, only } = form;
  /** The item that takes the focus once it is drawn: a new one, or the one next to what was taken out. */
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (next.current === null) return;
    const box = document.getElementById(inputId('item-' + next.current));
    next.current = null;
    box?.focus();
    box?.scrollIntoView?.({ block: 'nearest' });
  });
  const set = (to: GoalForm['items'], focus?: string) => {
    if (focus) next.current = focus;
    change({ items: to });
  };
  const add = (at: number) => {
    const item = newItem();
    set([...items.slice(0, at), item, ...items.slice(at)], item.id);
  };
  /** Enter goes on to the next one, and from the last one makes another; not from one with nothing in it. */
  const goOn = (at: number) => {
    const after = items[at + 1];
    if (after) document.getElementById(inputId('item-' + after.id))?.focus();
    else if (items[at]!.name.trim() && items.length < ITEMS.max) add(at + 1);
  };
  const takeOut = (at: number) => {
    const left = items.filter((_, i) => i !== at);
    if (!left.length) left.push(newItem());
    set(left, left[Math.min(at, left.length - 1)]!.id);
  };
  const paste = (e: ClipboardEvent, id: string) => {
    const pasted = withPasted(items, id, e.clipboardData.getData('text'));
    if (!pasted) return;
    e.preventDefault();
    const was = new Set(items.map((i) => i.id));
    set(pasted, pasted.filter((i) => !was.has(i.id)).at(-1)!.id);
  };
  return (
    <>
      <ol className="mk-items">
        {items.map((item, at) => (
          <li key={item.id}>
            <div>
              {/* `onPaste` on the line: the box is the creator's own. */}
              <div className="mk-item" onPaste={(e) => paste(e, item.id)}>
                <TextBox
                  field={'item-' + item.id}
                  label={t('goalMaker.item', { n: at + 1 })}
                  value={item.name}
                  onChange={(name) => change({ items: items.map((i) => (i.id === item.id ? { ...i, name } : i)) })}
                  problems={problems}
                  maxLength={MAX_NAME}
                  userText
                  onEnter={() => goOn(at)}
                />
              </div>
              {done?.has(item.id) ? (
                <span className="mk-done" title={t('yearGoals.done')}>
                  <UiIcon name="check" />
                  <span className="vh">{t('yearGoals.done')}</span>
                </span>
              ) : (
                <IconButton
                  icon="x"
                  label={t('goalMaker.itemOut', { name: item.name.trim() || t('goalMaker.item', { n: at + 1 }) })}
                  onClick={() => takeOut(at)}
                />
              )}
            </div>
            <FieldProblems field={'item-' + item.id} problems={problems} />
          </li>
        ))}
      </ol>
      <FieldProblems field="items" problems={problems} />
      <Button
        kind="text"
        icon="plus"
        className="mk-add"
        id={inputId('items')}
        disabled={items.length >= ITEMS.max}
        onClick={() => add(items.length)}
      >
        {t('goalMaker.addItem')}
      </Button>
      {fixed ? null : (
        <div className="mk-asked">
          <Choice
            label={t('goalMaker.asked')}
            value={only === null ? 'all' : 'some'}
            onChange={(value) => change({ only: value === 'all' ? null : '' })}
            options={[
              { value: 'all', text: t('goalMaker.askedAll') },
              { value: 'some', text: t('goalMaker.askedSome') },
            ]}
          />
          {only === null ? null : <HowMany {...{ form, change, problems }} />}
        </div>
      )}
      <p className="hint">{hint}</p>
    </>
  );
}

/** Of a list that asks for only some of its items: how many. `isShown`: what it is, over it too. */
export function HowMany({ form, change, problems, isShown }: FieldsProps & { isShown?: boolean }) {
  return (
    <div className="ed-field">
      {isShown ? (
        <label className="ed-label" htmlFor={inputId('only')}>
          {t('goalMaker.asked')}
        </label>
      ) : null}
      <div className="cr-line">
        <TextBox
          field="only"
          label={isShown ? undefined : t('goalMaker.howMany')}
          value={form.only ?? ''}
          onChange={(typed) => change({ only: typed })}
          problems={problems}
          number
        />
        <span>{t('goalMaker.ofItems', { count: form.items.filter((i) => i.name.trim()).length })}</span>
      </div>
      <FieldProblems field="only" problems={problems} />
    </div>
  );
}
