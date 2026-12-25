// What the Settings tab does with files, on the page's database: the export's three files and the import; and the
// two new starts below the Repository, the welcome's demo and the demo's "Start my own" (repository/start.ts). main.tsx
// hands over the driver the Repository was opened on. A file leaves as a download from the page and comes in through
// a file field, in a browser and in the Windows app alike, so no native command is needed (ADR 0012).
import type { SqlDriver } from '../db/driver';
import { backupJson, exportBackup, type Backup } from './export';
import { importBackup, importTarget, type ImportTarget } from './import';
import { startDemo, startOwn } from '../repository/start';

export class DataFiles {
  constructor(private readonly db: SqlDriver) {}

  /** Everything, as the JSON file the import reads. */
  async json(): Promise<string> {
    return backupJson(await exportBackup(this.db));
  }

  /** What an import would do here. */
  target(): Promise<ImportTarget> {
    return importTarget(this.db);
  }

  /** Import a file readBackup accepted; the page reloads afterwards, so everything reads the new data. */
  import(backup: Backup, replaceDemo: boolean): Promise<void> {
    return importBackup(this.db, backup, { replaceDemo });
  }

  /** The welcome screen's "Open the demo" (only on a new database); the page reloads afterwards. */
  startDemo(): Promise<void> {
    return startDemo(this.db);
  }

  /** The demo's "Start my own" (only on the demo): an empty database; the page reloads afterwards. */
  startOwn(): Promise<void> {
    return startOwn(this.db);
  }
}

let files: DataFiles | null | undefined;

/** What the page's files are made from; null when there is none: the demo in memory (repository/memoryDemo.ts). */
export function setDataFiles(next: DataFiles | null): void {
  files = next;
}

/** False while the page shows the demo in memory: nothing to export or import, and nowhere to start one's own. */
export const hasDataFiles = (): boolean => files !== null;

export function dataFiles(): DataFiles {
  if (!files) throw new Error('The database is not open yet.');
  return files;
}

export type FileKind = 'json' | 'days' | 'timeline';

/** The file's name, with the day it was made: life-stats-2026-12-20.json, life-stats-days-2026-12-20.csv… */
export const fileName = (kind: FileKind, day: string): string =>
  kind === 'json' ? `life-stats-${day}.json` : `life-stats-${kind}-${day}.csv`;

/** The name of a copy of a database of another version: life-stats-version-3-2026-12-20.json. */
export const copyName = (version: number, day: string): string => `life-stats-version-${version}-${day}.json`;

const TYPES: Record<FileKind, string> = {
  json: 'application/json',
  days: 'text/csv;charset=utf-8',
  timeline: 'text/csv;charset=utf-8',
};

/** Save `text` as a download named `name`: a browser's or WebView's own download, into the Downloads folder. */
export function download(kind: FileKind, name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: TYPES[kind] }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The download has its own copy by the time this runs; a minute leaves room for a slow disk.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
