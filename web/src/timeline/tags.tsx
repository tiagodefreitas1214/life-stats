// Event tags: their names and colours from the definitions, each a dot with its word, and the chips that pick them.
import { DEFS } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { Chip } from '../parts/choices';
import { BUILT_IN_TAGS } from '../model/tags';
import { tagKey } from '../repository/rules';

/** The built-in tags' English names, by key. The page can't tell whether someone wrote a name themselves, so a tag is
 * translated while its name is still this one. */
const DEFAULT_TAGS: Record<string, string> = Object.fromEntries(BUILT_IN_TAGS);

/**
 * The tags to choose from, by the key an event stores: the built-in ones in their order, which a log holds only once an
 * event has used them, then the user's own.
 */
function tagList(): { key: string; label: string }[] {
  const held = (DEFS?.tags ?? []).map((x) => ({ key: tagKey(x), label: x.name || tagKey(x) }));
  const builtIn = BUILT_IN_TAGS.map(([key, label]) => held.find((x) => x.key === key) ?? { key, label });
  return [...builtIn, ...held.filter((x) => !(x.key in DEFAULT_TAGS))];
}

/** A tag's name, or undefined when the tag is no longer there. */
const ownLabel = (key: string): string | undefined => tagList().find((x) => x.key === key)?.label;

/** Whether a tag still has its default name, which is shown translated, rather than words someone wrote. */
const isDefaultTag = (key: string): boolean => {
  const label = ownLabel(key);
  return label !== undefined && DEFAULT_TAGS[key] === label;
};

/** A tag's name (a default one in the page's language); a tag no longer there shows its key. */
export const tagLabel = (key: string): string => (isDefaultTag(key) ? t('tags.' + key) : (ownLabel(key) ?? key));

/** data-user-text marks the names someone wrote, which are never translated. */
const userText = (key: string) => (isDefaultTag(key) ? undefined : true);

/** Tags take the category colours in turn; a tag no longer there is grey. */
function tagVars(key: string) {
  const i = tagList().findIndex((x) => x.key === key);
  return { '--tag': i < 0 ? 'var(--quiet)' : `var(--cat-${(i % 5) + 1})` };
}

/** A tag's dot, then its name. */
const TagName = ({ tag, dot = true }: { tag: string; dot?: boolean }) => (
  <>
    {dot ? <span className="tag-dot" style={tagVars(tag)} /> : null}
    <span data-user-text={userText(tag)}>{tagLabel(tag)}</span>
  </>
);

/** An event's tags, in words: nothing to press. */
export const TagWords = ({ tags }: { tags: readonly string[] }) => (
  <ul className="tags">
    {tags.map((k) => (
      <li key={k}>
        <TagName tag={k} />
      </li>
    ))}
  </ul>
);

interface TagPickerProps {
  /** The id of what is asked, over the tags. */
  labelledBy?: string;
  label?: string;
  selected: readonly string[];
  onChange: (tags: string[]) => void;
  /** A first one, "All", for none of them. */
  all?: boolean;
}

/** The tags to choose from, several at once: the live ones, then those chosen that are no longer there (an old event
 * keeps its tags). */
export function TagPicker({ labelledBy, label, selected, onChange, all = false }: TagPickerProps) {
  const known = tagList().map((t) => t.key);
  const keys = known.concat(selected.filter((k) => !known.includes(k)));
  return (
    <div className="tagpick" role="group" aria-labelledby={labelledBy} aria-label={label}>
      {all ? (
        <Chip on={!selected.length} onClick={() => onChange([])}>
          {t('timeline.all')}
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
