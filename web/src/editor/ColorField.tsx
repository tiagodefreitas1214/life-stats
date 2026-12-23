// Screen 4's colour (step 5.8b): "The category's colour" first, then the colours (components/ColorChoice.tsx). The
// colour draws the card's edge, its icon and its chart line; the name beside it says what it is.
import { ColorChoice } from '../components/ColorChoice';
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
  return (
    <ColorChoice
      name="ed-color"
      legend={t('editor.save.color')}
      value={value}
      onChange={onChange}
      none={{ label: t('editor.save.categoryColor'), color: categoryColor }}
    >
      <FieldProblems field="color" problems={problems} />
    </ColorChoice>
  );
}
