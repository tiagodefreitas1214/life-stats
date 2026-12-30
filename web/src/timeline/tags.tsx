// The tags of events and year goals (model/tags.ts): their names and colours, each a dot with its word, the row of them that
// filters, and those a search finds (TagPages.tsx has the sheet to choose them). A built-in one shows its name in the page's
// language; one of the user's own, the name they wrote.
import { DEFS } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { colorVar, isColor } from '../colors';
import { BUILT_IN_TAGS, builtInColor, builtInNames, MILESTONE, OFFERED_TAGS, TAG_GROUPS } from '../model/tags';
import type { TagRow } from '../model/types';
import { Chip } from '../parts/choices';
import { searchable } from '../text';

export const isBuiltIn = (key: string) => BUILT_IN_TAGS.includes(key);
/** The user's own tags, in their order: an event names each by its id. */
const ownTags = () => (DEFS?.tags ?? []).filter((x) => x.key === null);
export const ownTag = (key: string) => ownTags().find((x) => x.id === key);

/** Every tag there is, in the order events have them: the built-in ones, then the user's own. */
const allTags = (): string[] => [...BUILT_IN_TAGS, ...ownTags().map((x) => x.id)];

/** How many there are to choose from: Milestone isn't offered any more. */
export const countTags = (): number => OFFERED_TAGS.length + ownTags().length;

/** Those of `keys` that are there, once each and in order: the tags that something has are the only ones worth a filter. */
export function tagsUsed(keys: readonly string[]): string[] {
  const used = new Set(keys);
  return allTags().filter((key) => used.has(key));
}

/** A tag's name; one that is no longer there has none. */
export const tagLabel = (key: string): string => (isBuiltIn(key) ? t('tags.' + key) : (ownTag(key)?.name ?? ''));
/** Those of `keys` that are still there. */
export const tagsThere = (keys: readonly string[]): string[] => keys.filter((key) => tagLabel(key) !== '');

/** A tag's colour: a built-in one's is its group's; one of the user's own with none is grey, and so is none at all. */
export function tagColor(key: string | null): string {
  const color = key === null ? null : isBuiltIn(key) ? builtInColor(key) : ownTag(key)?.color;
  return isColor(color) ? colorVar(color) : 'var(--quiet)';
}

export interface FoundTags {
  /** The groups that have some of the built-in ones, with their colour as CSS. */
  groups: { key: string; color: string; label: string; tags: string[] }[];
  own: TagRow[];
  /** The one that is called just so: then there is nothing to make. */
  named: string | null;
}

/**
 * What a search finds among the tags to choose from; all of them with none. A built-in one is found by its name in either
 * language, since neither can be another's. `kept`: Milestone isn't offered any more, but what has it keeps it, with those of Life.
 */
export function foundTags(query: string, kept: readonly string[]): FoundTags {
  const q = searchable(query);
  let named: string | null = null;
  const finds = (key: string, names: readonly string[]) => {
    if (names.some((name) => searchable(name) === q)) named ??= key;
    return names.some((name) => searchable(name).includes(q));
  };
  const groups = TAG_GROUPS.map(({ key, color, tags }) => ({
    key,
    color: colorVar(color),
    label: t('tagGroups.' + key),
    tags: [...tags, ...(key === 'life' && kept.includes(MILESTONE) ? [MILESTONE] : [])].filter((tag) =>
      finds(tag, builtInNames(tag)),
    ),
  })).filter((g) => g.tags.length);
  const own = ownTags().filter((tag) => finds(tag.id, [tag.name]));
  return { groups, own, named };
}

/** A tag's dot, then its name; data-user-text marks the names someone wrote, which are never translated. */
export const TagName = ({ tag, dot = true }: { tag: string; dot?: boolean }) => (
  <>
    {dot ? <span className="tag-dot" style={{ '--tag': tagColor(tag) }} /> : null}
    <span data-user-text={isBuiltIn(tag) ? undefined : true}>{tagLabel(tag)}</span>
  </>
);

/** An event's tags, in words: nothing to press. One that is no longer there isn't drawn. */
export function TagWords({ tags }: { tags: readonly string[] }) {
  const there = tagsThere(tags);
  return there.length ? (
    <ul className="tags">
      {there.map((k) => (
        <li key={k}>
          <TagName tag={k} />
        </li>
      ))}
    </ul>
  ) : null;
}

interface TagFilterProps {
  label: string;
  /** The tags of what is under it. One that is chosen is always there to let go. */
  tags: readonly string[];
  selected: readonly string[];
  onChange: (tags: string[]) => void;
  /** The word of the first one, for none of them. */
  all: string;
}

/** The tags that filter, in a row, several at once. */
export function TagFilter({ label, tags, selected, onChange, all }: TagFilterProps) {
  const keys = tagsThere([...tags, ...selected.filter((k) => !tags.includes(k))]);
  return (
    <div className="tagpick" role="group" aria-label={label}>
      <Chip on={!selected.length} onClick={() => onChange([])}>
        {all}
      </Chip>
      {keys.map((k) => {
        const on = selected.includes(k);
        return (
          <Chip key={k} on={on} onClick={() => onChange(toggled(selected, k))}>
            {on ? <UiIcon name="check" /> : null}
            <TagName tag={k} dot={!on} />
          </Chip>
        );
      })}
    </div>
  );
}

/** A tag list with one tag added or taken away. */
export const toggled = (list: readonly string[], key: string): string[] =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
