// The tags of events and year goals (model/tags.ts): their names and colours, each a dot with its word, and the chips that pick them. A
// built-in one shows its name in the page's language; one of the user's own, the name they wrote.
import { DEFS } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { colorVar, isColor } from '../colors';
import { BUILT_IN_TAGS, builtInColor, OFFERED_TAGS } from '../model/tags';
import { Chip } from '../parts/choices';

export const isBuiltIn = (key: string) => BUILT_IN_TAGS.includes(key);
/** The user's own tags, in their order: an event names each by its id. */
const ownTags = () => (DEFS?.tags ?? []).filter((x) => x.key === null);
const ownTag = (key: string) => ownTags().find((x) => x.id === key);

/** Every tag there is, in the order events have them: the built-in ones, then the user's own. */
const allTags = (): string[] => [...BUILT_IN_TAGS, ...ownTags().map((x) => x.id)];

/** The tags to choose from for an event: the built-in ones that are offered, then the user's own. */
export const offeredTags = (): string[] => [...OFFERED_TAGS, ...ownTags().map((x) => x.id)];

/** Those of `keys` that are there, once each and in order: the tags that something has are the only ones worth a filter. */
export function tagsUsed(keys: readonly string[]): string[] {
  const used = new Set(keys);
  return allTags().filter((key) => used.has(key));
}

/** A tag's name; one that is no longer there has none. */
export const tagLabel = (key: string): string => (isBuiltIn(key) ? t('tags.' + key) : (ownTag(key)?.name ?? ''));

/** A group of tags' name ("body": "Body and health"). */
export const tagGroupLabel = (group: string): string => t('tagGroups.' + group);

/** A tag's colour: a built-in one's is its group's; one of the user's own with none is grey, and so is none at all. */
export function tagColor(key: string | null): string {
  const color = key === null ? null : isBuiltIn(key) ? builtInColor(key) : ownTag(key)?.color;
  return isColor(color) ? colorVar(color) : 'var(--quiet)';
}

/** A tag's dot, then its name; data-user-text marks the names someone wrote, which are never translated. */
const TagName = ({ tag, dot = true }: { tag: string; dot?: boolean }) => (
  <>
    {dot ? <span className="tag-dot" style={{ '--tag': tagColor(tag) }} /> : null}
    <span data-user-text={isBuiltIn(tag) ? undefined : true}>{tagLabel(tag)}</span>
  </>
);

/** An event's tags, in words: nothing to press. One that is no longer there isn't drawn. */
export function TagWords({ tags }: { tags: readonly string[] }) {
  const there = tags.filter(tagLabel);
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

interface TagPickerProps {
  /** The id of what is asked, over the tags. */
  labelledBy?: string;
  label?: string;
  /** The tags to choose from. One that is chosen is always there to take off. */
  tags: readonly string[];
  selected: readonly string[];
  onChange: (tags: string[]) => void;
  /** The word of a first one, "All", for none of them. */
  all?: string;
}

/** The tags to choose from, several at once. */
export function TagPicker({ labelledBy, label, tags, selected, onChange, all }: TagPickerProps) {
  const keys = [...tags, ...selected.filter((k) => !tags.includes(k))].filter(tagLabel);
  return (
    <div className="tagpick" role="group" aria-labelledby={labelledBy} aria-label={label}>
      {all ? (
        <Chip on={!selected.length} onClick={() => onChange([])}>
          {all}
        </Chip>
      ) : null}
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
const toggled = (list: readonly string[], key: string): string[] =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
