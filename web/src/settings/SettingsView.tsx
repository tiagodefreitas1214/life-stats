// The Settings tab: how the app looks, is laid out and reads, and which language it speaks (the list is in options.ts). The
// values live on <html>, where the CSS reads them (look.ts puts the saved ones there at start). A choice shows at once
// (cross-faded), then is saved; if saving fails, the old value comes back.
import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { repository } from '../data';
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
  const [status, setStatus] = useState('');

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
    setStatus(t('common.saving')); // after the change, so a new language writes it in its own words
    try {
      await repository().saveSettings({ [item.key]: value });
      rememberLook();
      setStatus(t('common.saved'));
    } catch (e) {
      void transition(show(before), ['theme']);
      setStatus(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) }));
    }
  }

  return (
    <>
      <div className="viewhead">
        <h2>{t('settings.heading')}</h2>
        <span className="savestate" id="settings-status" role="status">
          {status}
        </span>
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
        <YourData onStatus={setStatus} />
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
  if (item.kind === 'segmented' || item.kind === 'font')
    return group(
      item.kind === 'font' ? 'seg fonts' : 'seg',
      shownOptions(item).map((o) => radio(o, undefined, optionLabel(item, o))),
    );
  if (item.kind === 'accent') {
    return group(
      'swatches',
      item.options.map((o) =>
        radio(
          o,
          'swatch',
          <>
            <AccentDot accent={o.value} />
            <span>{optionLabel(item, o)}</span>
          </>,
        ),
      ),
    );
  }
  return group(
    'choices',
    item.options.map((o) =>
      radio(
        o,
        'choice',
        <>
          <Preview item={item} value={o.value} values={values} />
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

function Preview({ item, value, values }: { item: Setting; value: string; values: Values }) {
  // A style, light and dark, in the palettes and accent you have chosen.
  if (item.kind === 'style') {
    return (
      <span className="sp-pair" aria-hidden="true">
        <Half mode="light" style={value} values={values} />
        <Half mode="dark" style={value} values={values} />
      </span>
    );
  }
  // A palette in the style and accent you have chosen.
  if (item.kind === 'palette') {
    return (
      <span className="sp-pair one" aria-hidden="true">
        <Half mode={item.mode ?? 'light'} palette={value} values={values} />
      </span>
    );
  }
  return <LayoutPreview view={value} />;
}

/**
 * A small piece of the app in one mode, drawn from the real tokens. Its style and palette are fixed when given;
 * otherwise they follow the current settings, like the accent always does.
 */
function Half({
  mode,
  style,
  palette,
  values,
}: {
  mode: 'light' | 'dark';
  style?: string;
  palette?: string;
  values: Values;
}) {
  return (
    <span
      className="sp"
      data-mode={mode}
      data-style={style ?? values.style}
      data-palette={palette ?? values[mode === 'dark' ? 'darkPalette' : 'lightPalette']}
      data-accent={values.accent}
    >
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
            <i className="fill f-ok" style={{ width: '64%' }} />
            <b className="tick" style={{ left: '56%' }} />
            <b className="tick" style={{ left: '80%' }} />
          </span>
        </span>
      </span>
      <span className="sp-btn">{t('common.save')}</span>
      <span className="sp-dots">
        {[1, 2, 3, 4, 5].map((n) => (
          <i key={n} style={{ background: `var(--cat-${n})` }} />
        ))}
      </span>
    </span>
  );
}

/** An accent's two shades: light mode top left, dark mode bottom right (the dot is turned 45 degrees). */
function AccentDot({ accent }: { accent: string }) {
  return (
    <span className="dot" aria-hidden="true">
      <i data-accent={accent} data-mode="light" />
      <i data-accent={accent} data-mode="dark" />
    </span>
  );
}

/** A sketch of the two metric layouts. */
function LayoutPreview({ view }: { view: string }) {
  const n = view === 'cards' ? 6 : 4;
  return (
    <span className={'lp ' + view} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ '--cat': `var(--cat-${(i % 3) + 1})` }} />
      ))}
    </span>
  );
}
