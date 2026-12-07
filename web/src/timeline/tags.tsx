// Event tags: their names and colours from the config, a tag as a chip, and the toggle buttons that pick tags.
import { CONFIG } from '../data';

const tagList = () => CONFIG?.eventTags ?? [];

/** A tag's name from the config; a tag no longer there shows its key. */
export const tagLabel = (key: string): string => tagList().find((t) => t.key === key)?.label ?? key;

/** Tags take the category colours in turn; a tag no longer in the config is grey. */
export function tagVars(key: string) {
  const i = tagList().findIndex((t) => t.key === key);
  return { '--tag': i < 0 ? 'var(--muted)' : `var(--cat-${(i % 5) + 1})` };
}

export function TagChip({ tag }: { tag: string }) {
  return (
    <span className="tag" style={tagVars(tag)} data-user-text>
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
          data-user-text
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
