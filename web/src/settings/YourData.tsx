// "Export" and "Import" in Settings: the export's three files, with the warning that they are not encrypted, and the
// import of an export of everything (backup/). An import replaces the demo after a yes, refuses a log of the person's
// own, and reloads the page once it is in, so every tab reads the new data.
import { useState, type ChangeEvent } from 'react';
import { daysCsv, timelineCsv } from '../backup/csv';
import { dataFiles, download, fileName, type FileKind } from '../backup/files';
import { readBackup } from '../backup/import';
import { repository, today } from '../data';
import { t } from '../i18n';
import { StatusLine, said } from '../components/StatusLine';
import { UiIcon } from '../icons/UiIcon';
import { ask } from '../parts/ask';
import { Button } from '../parts/Button';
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

/** "Export": a row for each of the three files, with what is in it, and how the last one went. */
export function ExportScreen() {
  const [status, setStatus] = useState(said(''));
  const save = async (kind: FileKind) => setStatus(said(await exportNow(kind)));
  return (
    <>
      <ul className="surface set-rows" id="setting-export">
        {(['json', 'days', 'timeline'] as const).map((kind) => {
          const name = t('backup.export.' + kind);
          return (
            <li key={kind} className="set-row">
              <div className="set-words">
                <b>{name}</b>
                <span>{t('backup.export.' + kind + 'Line')}</span>
              </div>
              <Button icon="download" aria-label={t('backup.export.one', { name })} onClick={() => void save(kind)}>
                {t('backup.export.label')}
              </Button>
            </li>
          );
        })}
      </ul>
      <StatusLine id="settings-status" outcome={status} />
      <p className="hint" id="export-not-encrypted">
        {t('backup.export.notEncrypted')}
      </p>
    </>
  );
}

/** "Import": what it does, and the file. `reload` runs after it: tests replace it. */
export function ImportScreen({ reload = () => location.reload() }: { reload?: () => void }) {
  const [status, setStatus] = useState(said(''));
  const [busy, setBusy] = useState(false);

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!file) return;
    setBusy(true);
    try {
      await importChosen(file, (text) => setStatus(said(text)), reload);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface set-import" id="setting-import">
      <p>{t('backup.import.help')}</p>
      <label className="btn btn-main filepick" aria-disabled={busy || undefined}>
        <UiIcon name="upload" />
        {t('backup.import.choose')}
        <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => void importFile(e)} />
      </label>
      <StatusLine id="settings-status" outcome={status} />
    </div>
  );
}
