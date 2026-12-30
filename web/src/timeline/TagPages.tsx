// The tags to choose from, one sheet for events and goals (docs/specs/design/goals.md, "The tags"): a search, the built-in
// ones in their groups and the user's own in a last one. What is searched and isn't there can be made, and one of the
// user's own has its "⋯". An event takes several, a goal one. They are pages, and whoever asks for them draws the sheet: over
// the event's panel it is a sheet of its own, and in a sheet that is already open, its next page.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ColorChoice } from '../components/ColorChoice';
import { problemOf } from '../editor/say';
import { Words } from '../editor/Words';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { MAX_TAG_NAME } from '../model/limits';
import type { TagRow } from '../model/types';
import { ask, discardTyped } from '../parts/ask';
import { Button } from '../parts/Button';
import { Chip } from '../parts/choices';
import { Field } from '../parts/Field';
import { Menu, type MenuItem } from '../parts/Menu';
import type { TagDraft } from '../repository/tags';
import { named } from '../shell/notice';
import { searchable } from '../text';
import { deleteTagNow, hasTagSaid, saveTag } from './tagChange';
import { foundTags, ownTag, TagName, tagColor, tagLabel, toggled } from './tags';
import { setTagUnsaved } from './unsaved';

interface TagPagesProps {
  /** An event's can be several; a goal has one, and choosing it goes back. */
  several: boolean;
  selected: readonly string[];
  onChange: (tags: string[]) => void;
  /** What it came with: one that isn't offered any more is there to take off, and to put back. */
  kept?: readonly string[];
}

/** What a sheet needs to draw the page that is open. */
export interface TagPage {
  /** 1, the tags; 2, the name and colour of one. */
  page: 1 | 2;
  title: ReactNode;
  sub: ReactNode;
  /** To the page before: from the tags, to what asked for them. */
  onBack: () => void;
  foot: ReactNode;
  children: ReactNode;
}

export interface TagPages {
  open: () => void;
  /** Closes them, asking first with a name or a colour changed; not while one is being saved. */
  leave: () => Promise<void>;
  /** Null while they are closed. */
  shown: TagPage | null;
  /** The name or the colour of one is changed, and not saved. */
  typed: boolean;
}

/** One of the user's own, being changed. */
interface Editing {
  tag: TagRow;
  draft: TagDraft;
}

/** Does `change`, and brings one of the user's own into view with the focus on it, once all is drawn in its new place. */
function showTag(id: string, change?: () => void) {
  if (change) flushSync(change);
  requestAnimationFrame(() => {
    const chip = document.getElementById(placeOf(id))?.querySelector<HTMLElement>('button');
    chip?.focus({ preventScroll: true });
    chip?.scrollIntoView?.({ block: 'nearest' });
  });
}
const placeOf = (id: string) => 'tag-' + id;

export function useTagPages({ several, selected, onChange, kept = [] }: TagPagesProps): TagPages {
  const form = useId();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const typed =
    !!editing && (editing.draft.name.trim() !== editing.tag.name || editing.draft.color !== editing.tag.color);
  useEffect(() => {
    setTagUnsaved(typed);
    return () => setTagUnsaved(false);
  }, [typed]);

  const change = (draft: TagDraft) => {
    setProblem('');
    setEditing((was) => was && { ...was, draft });
  };
  const toList = () => {
    setEditing(null);
    setProblem('');
  };
  const close = () => {
    toList();
    setOpen(false);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    try {
      await saveTag(editing.tag.id, editing.draft);
      showTag(editing.tag.id, toList);
    } catch (failure) {
      setProblem(problemOf(failure));
    } finally {
      setSaving(false);
    }
  };
  const pick = (key: string) => {
    if (several) return onChange(toggled(selected, key));
    onChange(selected.includes(key) ? [] : [key]);
    close();
  };

  const list = (): TagPage => ({
    page: 1,
    title: t(several ? 'timeline.tags' : 'tagSheet.one'),
    sub: t('tagSheet.same'),
    onBack: close,
    foot: null,
    children: (
      <TagList
        selected={selected}
        kept={kept}
        onPick={pick}
        onEdit={(tag) => setEditing({ tag, draft: { name: tag.name, color: tag.color } })}
      />
    ),
  });
  const one = ({ tag, draft }: Editing): TagPage => ({
    page: 2,
    title: t('tagSheet.nameAndColour'),
    sub: <span data-user-text>{tag.name}</span>,
    onBack: () => void (async () => !saving && (!typed || (await ask(discardTyped()))) && toList())(),
    foot: (
      <Button kind="main" type="submit" form={form} saving={saving}>
        {t('common.save')}
      </Button>
    ),
    children: (
      <form id={form} className="categoryform" onSubmit={(e) => void save(e)}>
        <Field
          label={t('settings.categories.name')}
          value={draft.name}
          maxLength={MAX_TAG_NAME}
          problem={problem}
          autoComplete="off"
          data-user-text
          onChange={(e) => change({ ...draft, name: e.currentTarget.value })}
        />
        <TagColor value={draft.color} onChange={(color) => change({ ...draft, color })} />
      </form>
    ),
  });
  return {
    open: () => setOpen(true),
    leave: async () => {
      if (!saving && (!typed || (await ask(discardTyped())))) close();
    },
    shown: !open ? null : editing ? one(editing) : list(),
    typed,
  };
}

/** The colours of the metrics, or grey for none. */
function TagColor({ value, onChange }: { value: string | null; onChange: (color: string | null) => void }) {
  return (
    <ColorChoice
      name={useId()}
      legend={t('settings.categories.color')}
      value={value}
      onChange={onChange}
      none={{ label: t('tagSheet.grey'), color: 'var(--quiet)' }}
    />
  );
}

interface TagListProps {
  selected: readonly string[];
  kept: readonly string[];
  onPick: (key: string) => void;
  onEdit: (tag: TagRow) => void;
}

function TagList({ selected, kept, onPick, onEdit }: TagListProps) {
  const [query, setQuery] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const { groups, own, named: called } = foundTags(query, [...kept, ...selected]);
  const none = !groups.length && !own.length;
  const makes = searchable(query) !== '' && called === null;
  const make = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { id } = await saveTag(null, { name: query.trim(), color });
      showTag(id, () => {
        setQuery('');
        setColor(null);
        onPick(id);
      });
    } catch (e) {
      setProblem(problemOf(e));
    } finally {
      setSaving(false);
    }
  };
  /** Enter in the search: the one that is called so, or a new one when nothing else was found. */
  const enter = () => {
    if (called !== null && !selected.includes(called)) onPick(called);
    else if (makes && none) void make();
  };
  return (
    <div className="tagsheet">
      <div className="field set-search tagsheet-search">
        <UiIcon name="search" />
        <input
          type="search"
          value={query}
          maxLength={MAX_TAG_NAME}
          placeholder={t('tagSheet.search')}
          aria-label={t('tagSheet.search')}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.currentTarget.value);
            setProblem('');
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            enter();
          }}
        />
      </div>
      {groups.map(({ key, color, label, tags }) => (
        <TagGroup key={key} color={color} label={label}>
          {tags.map((tag) => (
            <TagChip key={tag} tag={tag} on={selected.includes(tag)} onPick={onPick} />
          ))}
        </TagGroup>
      ))}
      {own.length ? (
        <TagGroup label={t('tagSheet.yours')}>
          {own.map((tag) => (
            <OwnTag key={tag.id} tag={tag} on={selected.includes(tag.id)} onPick={onPick} onEdit={onEdit} />
          ))}
        </TagGroup>
      ) : null}
      {/* Always there, so a screen reader hears it when a search finds nothing. */}
      <p className="hint" role="status">
        {none ? t('tagSheet.none') : null}
      </p>
      {makes ? (
        <div className="tagsheet-new">
          <TagColor value={color} onChange={setColor} />
          <Button kind="main" icon="plus" saving={saving} onClick={() => void make()}>
            <span>
              <Words pieces={named('tagSheet.create', query.trim())} />
            </span>
          </Button>
          {problem ? (
            <p className="field-problem" role="alert">
              <UiIcon name="triangle-exclamation-point" lead />
              {problem}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Tags under a name: with its dot, in the colour of all of them; the user's own have one each. */
function TagGroup({ label, color, children }: { label: string; color?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <h3 id={id}>
        {color ? <span className="tag-dot" style={{ '--tag': color }} /> : null}
        {label}
      </h3>
      <div className="tagpick">{children}</div>
    </div>
  );
}

function TagChip({
  tag,
  on,
  dot = false,
  onPick,
}: {
  tag: string;
  on: boolean;
  dot?: boolean;
  onPick: TagListProps['onPick'];
}) {
  return (
    <Chip on={on} onClick={() => onPick(tag)}>
      {on ? <UiIcon name="check" /> : null}
      <TagName tag={tag} dot={dot && !on} />
    </Chip>
  );
}

function OwnTag({ tag, on, onPick, onEdit }: { tag: TagRow; on: boolean } & Pick<TagListProps, 'onPick' | 'onEdit'>) {
  const items = (): MenuItem[] => [
    { icon: 'square-pen', text: t('tagSheet.nameAndColour'), onPick: () => onEdit(ownTag(tag.id) ?? tag) },
    {
      icon: 'trash',
      text: t('common.delete'),
      danger: true,
      onPick: () => void deleteTagNow(tag, () => showTag(tag.id)),
    },
  ];
  return (
    <span className="tagsheet-own" id={placeOf(tag.id)}>
      <span data-about="">
        <TagChip tag={tag.id} on={on} dot onPick={onPick} />
      </span>
      <Menu
        label={t('timeline.options', { name: tag.name })}
        title={{
          mark: <span className="tag-dot" style={{ '--tag': tagColor(tag.id) }} />,
          name: tagLabel(tag.id),
          own: true,
          line: hasTagSaid(tag.id) || null,
        }}
        items={items}
      />
    </span>
  );
}
