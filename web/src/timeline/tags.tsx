// Event tags: their names and colours from the config, a tag as a chip, and the toggle buttons that pick tags.
import { CONFIG } from '../data';
import { t } from '../i18n';

const tagList = () => CONFIG?.eventTags ?? [];

// The tags the server gives a config with no "eventTags" (DEFAULT_EVENT_TAGS in lifestats.py), in English. The page
// can't tell whether a config wrote them itself, so a tag is translated while its name is still the default one.
const DEFAULT_TAGS: Record<string, string> = {
  milestone: 'Milestone',
  change: 'Life change',
  health: 'Health',
  travel: 'Travel',
  work: 'Work & study',
  social: 'Social',
};

/** A tag's name in the config, or undefined when the config no longer has it. */
const ownLabel = (key: string): string | undefined => tagList().find((x) => x.key === key)?.label;

/** Whether a tag still has its default name, which is shown translated, rather than words someone wrote. */
const isDefaultTag = (key: string): boolean => {
  const label = ownLabel(key);
  return label !== undefined && DEFAULT_TAGS[key] === label;
};

/** A tag's name from the config (a default one in the page's language); a tag no longer there shows its key. */
export const tagLabel = (key: string): string => (isDefaultTag(key) ? t('tags.' + key) : (ownLabel(key) ?? key));

/** data-user-text marks the names someone wrote, which are never translated. */
const userText = (key: string) => (isDefaultTag(key) ? undefined : true);

/** Tags take the category colours in turn; a tag no longer in the config is grey. */
export function tagVars(key: string) {
  const i = tagList().findIndex((x) => x.key === key);
  return { '--tag': i < 0 ? 'var(--muted)' : `var(--cat-${(i % 5) + 1})` };
}

export function TagChip({ tag }: { tag: string }) {
  return (
    <span className="tag" style={tagVars(tag)} data-user-text={userText(tag)}>
      {tagLabel(tag)}
    </span>
  );
}

/**
 * Toggle buttons for tags, in a named group: the config's tags, then any chosen tag it no longer has (an old event
 * keeps its tags).
 */
export function TagPicker({
  label,
  id,
  selected,
  onToggle,
}: {
  label: string;
  id?: string;
  selected: readonly string[];
  onToggle: (key: string) => void;
}) {
  const known = tagList().map((t) => t.key);
  const keys = known.concat(selected.filter((k) => !known.includes(k)));
  return (
    <div className="tagpick" id={id} role="group" aria-label={label}>
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          className="tag"
          style={tagVars(k)}
          aria-pressed={selected.includes(k)}
          onClick={() => onToggle(k)}
          data-user-text={userText(k)}
        >
          {tagLabel(k)}
        </button>
      ))}
    </div>
  );
}

/** A tag list with one tag added or taken away. */
export const toggled = (list: readonly string[], key: string): string[] =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
