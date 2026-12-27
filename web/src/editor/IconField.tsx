// The icon: eight in view, and an arrow that opens all of them with a search, which finds them by a word in English or
// Spanish, "No icon" first. They are native radio buttons, so Tab reaches the group once and the arrow keys move between
// icons. Each is named by the icon's name in the page's language; the picture is hidden from screen readers.
import { useState } from 'react';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { iconLabel, isIcon, likelyIcons, searchIcons, type IconName } from '../icons/icons';
import { IconButton } from '../parts/Button';
import { FieldProblems, type Problems } from './fields';

interface IconFieldProps {
  value: string | null;
  /** The metric's name: the icons its words find come first. */
  name: string;
  onChange: (icon: string | null) => void;
  problems: Problems;
}

export function IconField({ value, name, onChange, problems }: IconFieldProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // The eight keep their places while one after another is tried; one chosen among all of them comes first.
  const [likely, setLikely] = useState(() => likelyIcons(name, value));
  if (isIcon(value) && !likely.includes(value)) setLikely(likelyIcons(name, value));
  const found = searchIcons(query);
  // The chosen icon stays in the grid while a search hides it, so the group always shows what is chosen.
  const all = isIcon(value) && !found.includes(value) ? [value, ...found] : found;
  const choice = (icon: IconName) => (
    <label key={icon} className="cr-icon" title={iconLabel(icon)}>
      <input type="radio" name="ed-icon" checked={value === icon} onChange={() => onChange(icon)} />
      <Icon name={icon} />
      <span className="vh">{iconLabel(icon)}</span>
    </label>
  );
  return (
    <fieldset className="ed-field cr-icons">
      <legend>{t('editor.save.icon')}</legend>
      <div className="cr-icon-row">
        {open ? (
          <input
            type="search"
            className="text"
            aria-label={t('editor.save.iconSearch')}
            placeholder={t('editor.save.iconSearchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            // Enter in the box chooses nothing and sends nothing: the first icon found is one arrow key away.
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
            }}
          />
        ) : (
          likely.map(choice)
        )}
        <IconButton
          icon="chevron-down"
          label={t('editor.save.allIcons')}
          aria-expanded={open}
          className="cr-icon-all"
          onClick={() => {
            setOpen(!open);
            setQuery('');
          }}
        />
      </div>
      {open ? (
        <div className="cr-icon-grid">
          <label className="cr-icon is-none">
            <input type="radio" name="ed-icon" checked={value === null} onChange={() => onChange(null)} />
            <span>{t('editor.save.noIcon')}</span>
          </label>
          {all.map(choice)}
        </div>
      ) : null}
      <FieldProblems field="icon" problems={problems} />
      {/* Always there while it is open, so a screen reader hears it when a search finds nothing. */}
      {open ? (
        <div className="hint" role="status">
          {found.length ? null : t('editor.save.iconNone', { q: query.trim() })}
        </div>
      ) : null}
    </fieldset>
  );
}
