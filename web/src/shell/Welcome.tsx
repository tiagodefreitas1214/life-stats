// The welcome screen (step 5.13b, drawn again in R.4e), in place of the tabs while the database is new. The ways in,
// from the top: a template, each opening the creator filled in on its last screen, or a metric of one's own; the demo;
// and importing a copy. At its end, how the app looks and its language, the same choices as in Settings. The first
// metric saved makes the database the user's, and the tabs take its place. "Look around…" and the import work below the
// Repository and reload the page.
import { useState, type ChangeEvent } from 'react';
import { dataFiles } from '../backup/files';
import { StatusLine, said } from '../components/StatusLine';
import { openCreator } from '../editor/open';
import { t, useLanguage } from '../i18n';
import { Icon } from '../icons/Icon';
import { Button } from '../parts/Button';
import { chooseSetting } from '../settings/choose';
import { ALL_SETTINGS } from '../settings/options';
import { SettingRow } from '../settings/SettingsView';
import { importChosen } from '../settings/YourData';
import { TEMPLATE_GROUPS, TEMPLATES } from '../templates/templates';

/** The settings offered here, in this order: the language first, since everything above is read in it. */
const OFFERED = ['language', 'palette', 'mode'].map((key) => ALL_SETTINGS.find((s) => s.key === key)!);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Welcome({ reload = () => location.reload() }: { reload?: () => void }) {
  useLanguage();
  const [status, setStatus] = useState(said('')); // the demo or the import, beside their buttons
  const [look, setLook] = useState(said('')); // the settings, beside them
  const [busy, setBusy] = useState(false);

  async function openDemo() {
    setBusy(true);
    setStatus(said(t('welcome.opening')));
    try {
      await dataFiles().startDemo();
      reload();
    } catch (e) {
      setStatus(said(t('welcome.failed', { message: messageOf(e) })));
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
      await importChosen(file, (text) => setStatus(said(text)), reload);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="welcome" aria-labelledby="welcome-head">
      <div className="welcome-words">
        <h1 id="welcome-head">{t('welcome.title')}</h1>
        <p>{t('welcome.lead')}</p>
      </div>

      {TEMPLATE_GROUPS.map((group) => (
        <div key={group} className="welcome-group" role="group" aria-labelledby={'welcome-group-' + group}>
          <h2 id={'welcome-group-' + group}>{t('templates.group.' + group)}</h2>
          <div className="welcome-cards">
            {TEMPLATES.filter((tpl) => tpl.group === group).map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                className="surface welcome-card"
                disabled={busy}
                onClick={() => void openCreator('', { template: tpl.key })}
              >
                <Icon name={tpl.icon} />
                {t('templates.' + tpl.key + '.name')}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div className="welcome-ways">
        <Button kind="main" icon="plus" disabled={busy} onClick={() => void openCreator()}>
          {t('welcome.own')}
        </Button>
        <Button kind="text" disabled={busy} onClick={() => void openDemo()}>
          {t('welcome.openDemo')}
        </Button>
        <label className="btn btn-text filepick" aria-disabled={busy || undefined}>
          {t('welcome.import')}
          <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => void importFile(e)} />
        </label>
        <StatusLine id="welcome-status" outcome={status} />
      </div>

      <section className="welcome-look" aria-labelledby="welcome-look">
        <div className="welcome-words">
          <h2 id="welcome-look">{t('welcome.look')}</h2>
          <p className="hint">{t('welcome.lookHint')}</p>
        </div>
        {OFFERED.map((item) => (
          <SettingRow
            key={item.key}
            item={item}
            prefix="welcome-"
            onChoose={(value) => void chooseSetting(item, value, setLook)}
          />
        ))}
        <StatusLine id="welcome-saved" outcome={look} />
      </section>
    </section>
  );
}
