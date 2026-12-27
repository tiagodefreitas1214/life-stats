// "Your data" on the Settings tab: the export's three files, with the warning that they are not encrypted, and the
// import of an export of everything (backup/). An import replaces the demo after a yes, refuses a log of the person's
// own, and reloads the page once it is in, so every tab reads the new data.
import { useState, type ChangeEvent } from 'react';
import { daysCsv, timelineCsv } from '../backup/csv';
import { dataFiles, download, fileName, type FileKind } from '../backup/files';
import { readBackup } from '../backup/import';
import { repository, today } from '../data';
import { t } from '../i18n';
import { ask } from '../parts/ask';
import { tagLabel } from '../timeline/tags';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A file's text, made from the database now. */
async function fileText(kind: FileKind): Promise<string> {
  if (kind === 'json') return dataFiles().json();
  const repo = repository();
  if (kind === 'days') return daysCsv(await repo.getDefinitions(), await repo.getLog());
  return timelineCsv(await repo.listEvents(), tagLabel);
}

/** Make one of the files now and download it; says how it went, in words. */
export async function exportNow(kind: FileKind): Promise<string> {
  try {
    const name = fileName(kind, today());
    download(kind, name, await fileText(kind));
    return t('backup.export.done', { file: name });
  } catch (e) {
    return t('backup.export.failed', { message: messageOf(e) });
  }
}

/**
 * Import a chosen file: into an empty or new database (the welcome screen's), in place of the demo after a yes, never
 * over a log of the person's own; then `reload`, so every tab reads the new data. Says how it went through `onStatus`.
 */
export async function importChosen(file: File, onStatus: (text: string) => void, reload: () => void): Promise<void> {
  try {
    const backup = readBackup(await file.text());
    const target = await dataFiles().target();
    if (target === 'user') return onStatus(t('backup.import.refused'));
    const yes =
      target !== 'demo' ||
      (await ask({
        title: t('backup.import.replaceTitle'),
        text: t('backup.import.replaceText'),
        action: t('backup.import.replace'),
      }));
    if (!yes) return onStatus('');
    onStatus(t('backup.import.importing'));
    await dataFiles().import(backup, target === 'demo');
    onStatus(t('backup.import.done'));
    reload();
  } catch (e) {
    onStatus(t('backup.import.failed', { message: messageOf(e) }));
  }
}

export function YourData({
  onStatus,
  reload = () => location.reload(),
}: {
  onStatus: (text: string) => void;
  /** After an import: tests replace the reload. */
  reload?: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function exportFile(kind: FileKind) {
    onStatus(await exportNow(kind));
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!file) return;
    setBusy(true);
    try {
      await importChosen(file, onStatus, reload);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="setgroup" aria-label={t('backup.group')}>
      <div className="eyebrow">{t('backup.group')}</div>
      <div className="setting" id="setting-export">
        <div className="sethead">
          <b>{t('backup.export.label')}</b>
          <span className="hint">{t('backup.export.help')}</span>
        </div>
        <div className="filebtns">
          {(['json', 'days', 'timeline'] as const).map((kind) => (
            <button key={kind} type="button" className="textbtn" onClick={() => void exportFile(kind)}>
              {t('backup.export.' + kind)}
            </button>
          ))}
        </div>
        <p className="hint" id="export-not-encrypted">
          {t('backup.export.notEncrypted')}
        </p>
      </div>
      <div className="setting" id="setting-import">
        <div className="sethead">
          <b>{t('backup.import.label')}</b>
          <span className="hint">{t('backup.import.help')}</span>
        </div>
        <label className="textbtn filepick" aria-disabled={busy}>
          {t('backup.import.choose')}
          <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => void importFile(e)} />
        </label>
      </div>
    </section>
  );
}
