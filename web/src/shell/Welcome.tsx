// The welcome screen (step 5.13b), drawn in place of the tabs while the database is new: three ways in. Choose what
// to track (the templates, each opening the creator filled in on its last screen, or one of your own), look around
// with the demo, or import a copy; and the language, chosen here first. The first metric saved makes the database the
// user's, and the tabs take its place. "Open the demo" and the import work below the Repository and reload the page.
import { useState, type ChangeEvent } from 'react';
import { dataFiles } from '../backup/files';
import { openCreator } from '../editor/open';
import { t, useLanguage } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { Icon } from '../icons/Icon';
import { applySetting, rememberLook } from '../settings/look';
import { ALL_SETTINGS, settingLabel } from '../settings/options';
import { Choices, valueOf } from '../settings/SettingsView';
import { importChosen } from '../settings/YourData';
import { repository } from '../data';
import { TEMPLATE_GROUPS, TEMPLATES } from '../templates/templates';

const LANGUAGE = ALL_SETTINGS.find((s) => s.key === 'language')!;
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Welcome({ reload = () => location.reload() }: { reload?: () => void }) {
  useLanguage();
  const [language, setLanguageValue] = useState(() => valueOf(LANGUAGE));
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function chooseLanguage(value: string) {
    applySetting(LANGUAGE, value);
    setLanguageValue(value);
    try {
      await repository().saveSettings({ language: value });
      rememberLook();
    } catch (e) {
      setStatus(t('common.notSaved', { message: messageOf(e) }));
    }
  }
  async function openDemo() {
    setBusy(true);
    setStatus(t('welcome.opening'));
    try {
      await dataFiles().startDemo();
      reload();
    } catch (e) {
      setStatus(t('welcome.failed', { message: messageOf(e) }));
      setBusy(false);
    }
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await importChosen(file, setStatus, reload);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="welcome" aria-labelledby="welcome-head">
      <h1 id="welcome-head">{t('welcome.title')}</h1>
      <p>{t('welcome.lead')}</p>
      <div className="setting" id="setting-language">
        <div className="sethead">
          <b id="label-language">{settingLabel(LANGUAGE)}</b>
        </div>
        <Choices item={LANGUAGE} values={{ language }} onChoose={(v) => void chooseLanguage(v)} />
      </div>

      <section className="welcome-way" aria-labelledby="welcome-track">
        <h2 id="welcome-track">{t('welcome.track')}</h2>
        <p className="hint">{t('welcome.trackHint')}</p>
        {TEMPLATE_GROUPS.map((group) => (
          <div key={group} role="group" aria-labelledby={'welcome-group-' + group}>
            <div className="eyebrow" id={'welcome-group-' + group}>
              {t('templates.group.' + group)}
            </div>
            <div className="welcome-chips">
              {TEMPLATES.filter((tpl) => tpl.group === group).map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  className="chip"
                  disabled={busy}
                  onClick={() => void openCreator('', tpl.key)}
                >
                  <Icon name={tpl.icon} />
                  {t('templates.' + tpl.key + '.name')}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button type="button" className="primary" disabled={busy} onClick={() => void openCreator()}>
          <UiIcon name="plus" lead />
          {t('welcome.own')}
        </button>
      </section>

      <section className="welcome-way" aria-labelledby="welcome-demo">
        <h2 id="welcome-demo">{t('welcome.demo')}</h2>
        <p className="hint">{t('welcome.demoHint')}</p>
        <button type="button" className="textbtn" disabled={busy} onClick={() => void openDemo()}>
          {t('welcome.openDemo')}
        </button>
      </section>

      <section className="welcome-way" aria-labelledby="welcome-import">
        <h2 id="welcome-import">{t('welcome.import')}</h2>
        <p className="hint">{t('welcome.importHint')}</p>
        <label className="textbtn filepick" aria-disabled={busy}>
          {t('backup.import.choose')}
          <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => void importFile(e)} />
        </label>
      </section>
      <p className="hint" role="status">
        {status}
      </p>
    </section>
  );
}
