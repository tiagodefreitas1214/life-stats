// The two repositories the contract tests run on, each with what the tests need to look underneath it: the fake (its
// rows checked by checkRows) and LocalRepository on SQLite WASM in memory (checked by checkModel). Both start from
// the test definitions, with each metric's ids derived from its key. No vitest import here: see
// repository/contract.test.ts.
import type { Row } from '../db/driver';
import { checkModel, checkRows, type Problem } from '../model/check';
import type { Repository } from '../repository/types';
import { memoryRepository } from './fixtures';
import { localRepository } from './local';

export interface Subject {
  repo: Repository;
  /** What is wrong with the rows underneath. */
  problems: () => Promise<Problem[]>;
  /** The metric archived, as the Repository will from step 5.6. */
  archive: (metric: string) => Promise<void>;
  /** Every value and +1 row as stored, deleted ones too: what no change of a metric may touch. */
  logged: () => Promise<Row[]>;
}

const byId = (a: Row, b: Row) => (String(a.id) < String(b.id) ? -1 : 1);

export const REPOSITORIES: [string, () => Promise<Subject>][] = [
  [
    'MemoryRepository',
    async () => {
      const repo = memoryRepository();
      return {
        repo,
        problems: async () => checkRows(repo.rows()),
        archive: async (metric) => repo.archive(metric),
        logged: async () => {
          const rows = repo.rows();
          return [...rows.get('metric_values')!, ...rows.get('metric_increments')!].sort(byId);
        },
      };
    },
  ],
  [
    'LocalRepository',
    async () => {
      const { repo, db } = await localRepository();
      return {
        repo,
        problems: () => checkModel(db),
        archive: async (metric) => {
          const now = new Date().toISOString();
          await db.batch([
            {
              sql: `UPDATE metrics SET state = 'archived', archived_at = ?, updated_at = ? WHERE id = ?`,
              params: [now, now, metric],
            },
          ]);
        },
        logged: async () =>
          [
            ...(await db.query('SELECT * FROM metric_values')),
            ...(await db.query('SELECT * FROM metric_increments')),
          ].sort(byId),
      };
    },
  ],
];
