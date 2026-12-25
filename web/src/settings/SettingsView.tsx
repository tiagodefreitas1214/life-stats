// The Settings tab: how the app looks and reads, and which language it speaks (the list is in options.ts; a choice is
// made and saved by choose.ts). The welcome screen ends with some of the same choices, drawn by the same SettingRow.
import { useState, type ReactNode } from 'react';
import { StatusLine, said } from '../components/StatusLine';
import { t } from '../i18n';
import { BrandLogo } from '../shell/BrandLogo';
import { fmt } from '../util';
import {
  SETTINGS,
  optionLabel,
  optionNote,
  settingHelp,
  shownOptions,
  settingLabel,
  type Setting,
  type SettingOption,
} from './options';
import { chooseSetting, useSettingValues } from './choose';
import { Metrics } from './Metrics';
import { hasDataFiles } from '../backup/files';
import { YourData } from './YourData';

export function SettingsView() {
  const [status, setStatus] = useState(said(''));
  return (
    <>
      <div className="viewhead">
        <h2>{t('settings.heading')}</h2>
        <StatusLine id="settings-status" outcome={status} />
      </div>
      <div className="settings">
        {SETTINGS.map((g) => (
          <section key={g.group} className="setgroup" aria-label={t('settings.group.' + g.group)}>
            <div className="eyebrow">{t('settings.group.' + g.group)}</div>
            {g.items.map((item) => (
              <SettingRow
                key={item.key}
                item={item}
                help={settingHelp(item)}
                onChoose={(v) => void chooseSetting(item, v, setStatus)}
              />
            ))}
          </section>
        ))}
        <Metrics />
        {hasDataFiles() ? <YourData onStatus={(text) => setStatus(said(text))} /> : null}
      </div>
    </>
  );
}

interface SettingRowProps {
  item: Setting;
  /** The line beside its name. */
  help?: string;
  /** Before its ids, where it is offered besides Settings: both can be on the page at once. */
  prefix?: string;
  onChoose: (value: string) => void;
}

/** A setting: its name, and its choices as a radio group with that name. */
export function SettingRow({ item, help, prefix = '', onChoose }: SettingRowProps) {
  const label = prefix + 'label-' + item.key;
  return (
    <div className="setting" id={prefix + 'setting-' + item.key}>
      <div className="sethead">
        <b id={label}>{settingLabel(item)}</b>
        {help ? <span className="hint">{help}</span> : null}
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
