// Screen 4's icon (step 5.8a): "No icon", then the icons as native radio buttons in a grid, so Tab reaches the group
// once and the arrow keys move between icons, with a search box that finds them by a word in English or Spanish.
// Each radio is named by the icon's name in the page's language; the picture beside it is hidden from screen readers.
import { useState } from 'react';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { iconLabel, isIcon, searchIcons } from '../icons/icons';
import { FieldProblems, type Problems } from './fields';

interface IconFieldProps {
  value: string | null;
  onChange: (icon: string | null) => void;
  problems: Problems;
}

export function IconField({ value, onChange, problems }: IconFieldProps) {
  const [query, setQuery] = useState('');
  const found = searchIcons(query);
  // The chosen icon stays in the grid while a search hides it, so the group always shows what is chosen.
  const shown = isIcon(value) && !found.includes(value) ? [value, ...found] : found;
  return (
    <fieldset className="ed-field ed-icons">
      <legend>{t('editor.save.icon')}</legend>
      <div className="hint" id="ed-icon-hint">
        {t('editor.save.iconHint')}
      </div>
      <input
        type="search"
        className="ed-iconsearch"
        aria-label={t('editor.save.iconSearch')}
        aria-describedby="ed-icon-hint"
        placeholder={t('editor.save.iconSearchPlaceholder')}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        // Enter in the box chooses nothing and sends nothing: the first icon found is one arrow key away.
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
      />
      <div className="ed-icongrid">
        <label className="ed-icon none">
          <input type="radio" name="ed-icon" checked={value === null} onChange={() => onChange(null)} />
          <span>{t('editor.save.noIcon')}</span>
        </label>
        {shown.map((name) => (
          <label key={name} className="ed-icon" title={iconLabel(name)}>
            <input type="radio" name="ed-icon" checked={value === name} onChange={() => onChange(name)} />
            <Icon name={name} />
            <span className="vh">{iconLabel(name)}</span>
          </label>
        ))}
      </div>
      <FieldProblems field="icon" problems={problems} />
      {/* Always there, so a screen reader hears it when a search finds nothing. */}
      <div className="hint" role="status">
        {found.length ? null : t('editor.save.iconNone', { q: query.trim() })}
      </div>
    </fieldset>
  );
}
