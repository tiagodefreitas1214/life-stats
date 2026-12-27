// A setting as the welcome screen offers it (R.4e): its name over its choices, the palettes as previews. Settings draws the
// same ones closer together (settings/SettingLine.tsx).
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useSettingValues } from '../settings/choose';
import {
  optionLabel,
  optionNote,
  settingLabel,
  shownOptions,
  type Setting,
  type SettingOption,
} from '../settings/options';
import { fmt } from '../util';
import { BrandLogo } from './BrandLogo';

interface SettingRowProps {
  item: Setting;
  onChoose: (value: string) => void;
}

/** A setting: its name, and its choices as a radio group with that name. */
export function SettingRow({ item, onChoose }: SettingRowProps) {
  const label = 'welcome-label-' + item.key;
  return (
    <div className="setting" id={'welcome-setting-' + item.key}>
      <div className="sethead">
        <b id={label}>{settingLabel(item)}</b>
      </div>
      <Choices item={item} label={label} onChoose={onChoose} />
    </div>
  );
}

function Choices({ item, label, onChoose }: { item: Setting; label: string; onChoose: (value: string) => void }) {
  const values = useSettingValues();
  const radio = (o: SettingOption, className: string | undefined, children: ReactNode) => (
    <button
      key={o.value}
      type="button"
      role="radio"
      className={className}
      data-value={o.value}
      aria-checked={o.value === values[item.key]}
      onClick={() => onChoose(o.value)}
    >
      {children}
    </button>
  );
  const group = (className: string, children: ReactNode) => (
    <div className={className} role="radiogroup" aria-labelledby={label}>
      {children}
    </div>
  );
  if (item.kind === 'segmented')
    return group(
      'seg',
      shownOptions(item).map((o) => radio(o, undefined, optionLabel(item, o))),
    );
  return group(
    'choices',
    item.options.map((o) =>
      radio(
        o,
        'choice',
        <>
          <PalettePreview palette={o.value} />
          <span className="clabel">
            {optionLabel(item, o)}
            <i aria-hidden="true" />
          </span>
          <span className="cnote">{optionNote(item, o)}</span>
        </>,
      ),
    ),
  );
}

// ------------------------------------------------------------ previews

/** A palette, light beside dark. */
function PalettePreview({ palette }: { palette: string }) {
  return (
    <span className="sp-pair" aria-hidden="true">
      <Half mode="light" palette={palette} />
      <Half mode="dark" palette={palette} />
    </span>
  );
}

/** A small piece of the app in one mode of a palette, drawn from the real tokens. */
function Half({ mode, palette }: { mode: 'light' | 'dark'; palette: string }) {
  return (
    <span className="sp" data-mode={mode} data-palette={palette}>
      <span className="sp-bar">
        <BrandLogo />
        Life Stats
      </span>
      <span className="sp-card">
        <span className="sp-fig">
          {fmt(7.25)}
          <small>/ 10</small>
        </span>
        <span className="meter">
          <span className="track">
            <i className="fill" style={{ width: '72%' }} />
          </span>
        </span>
      </span>
      <span className="sp-btn">{t('common.save')}</span>
      <span className="sp-dots">
        {['main', 'second', 'met', 'ideal'].map((name) => (
          <i key={name} style={{ background: `var(--${name})` }} />
        ))}
      </span>
    </span>
  );
}
