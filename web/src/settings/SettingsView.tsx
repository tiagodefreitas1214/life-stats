// The Settings tab: how the app looks and reads, and which language it speaks (the list is in options.ts). The values
// live on <html>, where the CSS reads them (look.ts puts the saved ones there at start). A choice shows at once
// (cross-faded), then is saved; if saving fails, the old value comes back.
import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { repository } from '../data';
import { StatusLine, said, wentThrough } from '../components/StatusLine';
import { t } from '../i18n';
import { BrandLogo } from '../shell/BrandLogo';
import { fmt, transition } from '../util';
import {
  ALL_SETTINGS,
  SETTINGS,
  optionLabel,
  optionNote,
  settingHelp,
  shownOptions,
  settingLabel,
  type Setting,
  type SettingOption,
} from './options';
import { applySetting, rememberLook } from './look';
import { Metrics } from './Metrics';
import { YourData } from './YourData';

type Values = Record<string, string>;

/** A setting's value as <html> has it now, or its default. */
export const valueOf = (item: Setting): string =>
  document.documentElement.getAttribute(item.attr) || item.options[0]?.value || '';

/** Every setting's value as <html> has it now. */
const readSettings = (): Values => Object.fromEntries(ALL_SETTINGS.map((item) => [item.key, valueOf(item)]));

export function SettingsView() {
  const [values, setValues] = useState(readSettings);
  const [status, setStatus] = useState(said(''));

  async function choose(item: Setting, value: string) {
    const before = valueOf(item); // <html>, not this render's values: two quick clicks must not undo each other
    if (value === before) return;
    // flushSync: the page is fully redrawn inside the transition's update, so the cross-fade ends on the new look.
    const show = (v: string) => () =>
      flushSync(() => {
        applySetting(item, v);
        setValues((old) => ({ ...old, [item.key]: v }));
      });
    await transition(show(value), ['theme']);
    setStatus(said(t('common.saving'))); // after the change, so a new language writes it in its own words
    try {
      await repository().saveSettings({ [item.key]: value });
      rememberLook();
      setStatus(wentThrough(t('common.saved')));
    } catch (e) {
      void transition(show(before), ['theme']);
      setStatus(said(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) })));
    }
  }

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
              <div key={item.key} className="setting" id={'setting-' + item.key}>
                <div className="sethead">
                  <b id={'label-' + item.key}>{settingLabel(item)}</b>
                  <span className="hint">{settingHelp(item)}</span>
                </div>
                <Choices item={item} values={values} onChoose={(v) => void choose(item, v)} />
              </div>
            ))}
          </section>
        ))}
        <Metrics />
        <YourData onStatus={(text) => setStatus(said(text))} />
      </div>
    </>
  );
}

/** A setting's choices: a radio group named by the setting's label (the element `label-<key>`). */
export function Choices({
  item,
  values,
  onChoose,
}: {
  item: Setting;
  values: Values;
  onChoose: (value: string) => void;
}) {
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
    <div className={className} role="radiogroup" aria-labelledby={'label-' + item.key}>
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
