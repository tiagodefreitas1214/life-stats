// A setting on the first page of Settings: its icon and its name, and its choices beside them; and the palettes, each in
// its own two colours. The list of settings is options.ts; a choice is made and saved by choose.ts.
import { useId, type ReactNode } from 'react';
import { usePhone } from '../components/useWide';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { Choice } from '../parts/choices';
import { useSettingValues } from './choose';
import { optionLabel, settingLabel, shownOptions, type Setting, type SettingOption } from './options';

interface SettingProps {
  item: Setting;
  onChoose: (value: string) => void;
}

/** The sizes of the text are shown, "A" smaller and larger, and named for who hears them. */
function shownText(item: Setting, o: SettingOption): ReactNode {
  const name = optionLabel(item, o);
  if (item.key !== 'textSize') return name;
  return (
    <span className="set-size">
      <span aria-hidden="true">
        A{o.value === 'normal' ? null : <UiIcon name={o.value === 'large' ? 'plus' : 'minus'} />}
      </span>
      <span className="vh">{name}</span>
    </span>
  );
}

export function SettingLine({ item, onChoose }: SettingProps) {
  const value = useSettingValues()[item.key] ?? null;
  return (
    <div className="set-line" id={'setting-' + item.key}>
      <span className="openrow-icon">
        <UiIcon name={item.icon} />
      </span>
      <b>{settingLabel(item)}</b>
      <Choice
        label={settingLabel(item)}
        options={shownOptions(item).map((o) => ({ value: o.value, text: shownText(item, o) }))}
        value={value}
        onChange={onChoose}
      />
    </div>
  );
}

/** The palettes, each a card with its two colours and its name; on a phone, the first word of it. */
export function Palettes({ item, onChoose }: SettingProps) {
  const value = useSettingValues()[item.key];
  const phone = usePhone();
  const group = useId();
  return (
    <div className="palettes" id={'setting-' + item.key} role="radiogroup" aria-label={settingLabel(item)}>
      {item.options.map((o) => (
        <label key={o.value} className="palette">
          <input
            type="radio"
            name={group}
            value={o.value}
            checked={o.value === value}
            aria-label={optionLabel(item, o)}
            onChange={() => onChoose(o.value)}
          />
          <span className="palette-dots" aria-hidden="true">
            <i data-mode="light" data-palette={o.value} />
            <i data-mode="light" data-palette={o.value} />
          </span>
          <b>{phone ? t('settings.palette.' + o.value + 'Short') : optionLabel(item, o)}</b>
        </label>
      ))}
    </div>
  );
}
