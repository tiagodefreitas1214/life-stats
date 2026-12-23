// Screen 4's colour (step 5.8b): "The category's colour" first, then the colours as native radio buttons, each a
// swatch named for a screen reader, so Tab reaches the group once and the arrow keys move between them. The colour
// draws the card's edge, its icon and its chart line; the name beside it says what it is.
import type { CSSProperties } from 'react';
import { COLORS, colorLabel, colorVar } from '../colors';
import { t } from '../i18n';
import { FieldProblems, type Problems } from './fields';

interface ColorFieldProps {
  value: string | null;
  onChange: (color: string | null) => void;
  /** The category's colour as CSS, shown on the first choice. */
  categoryColor: string;
  problems: Problems;
}

export function ColorField({ value, onChange, categoryColor, problems }: ColorFieldProps) {
  const swatch = (color: string) => ({ '--swatch': color }) as CSSProperties;
  return (
    <fieldset className="ed-field ed-colors">
      <legend>{t('editor.save.color')}</legend>
      <div className="ed-colorgrid">
        <label className="ed-color none" style={swatch(categoryColor)}>
          <input type="radio" name="ed-color" checked={value === null} onChange={() => onChange(null)} />
          <i aria-hidden="true" />
          <span>{t('editor.save.categoryColor')}</span>
        </label>
        {COLORS.map((name) => (
          <label key={name} className="ed-color" title={colorLabel(name)} style={swatch(colorVar(name))}>
            <input type="radio" name="ed-color" checked={value === name} onChange={() => onChange(name)} />
            <i aria-hidden="true" />
            <span className="vh">{colorLabel(name)}</span>
          </label>
        ))}
      </div>
      <FieldProblems field="color" problems={problems} />
    </fieldset>
  );
}
