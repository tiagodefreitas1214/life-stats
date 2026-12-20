// The SqlDriver of a browser page (ADR 0012): the database lives in db/worker.ts, on the origin's private file system,
// and the worker holds the lock that keeps it to one page at a time.
import type { SqlDriver } from './driver';
import type { Answer, Ask } from './worker';

/** Another tab or window of this page holds the database. */
export class DatabaseTaken extends Error {}

type Question = Ask extends infer A ? (A extends { id: number } ? Omit<A, 'id'> : never) : never;

export async function browserDriver(): Promise<SqlDriver> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (rows: unknown) => void; reject: (e: Error) => void }>();
  let next = 0;
  worker.onmessage = (e: MessageEvent<Answer>) => {
    const answer = e.data;
    const wait = waiting.get(answer.id);
    waiting.delete(answer.id);
    if ('error' in answer) wait?.reject(answer.taken ? new DatabaseTaken(answer.error) : new Error(answer.error));
    else wait?.resolve(answer.rows);
  };
  const ask = (question: Question) =>
    new Promise<unknown>((resolve, reject) => {
      const id = ++next;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ ...question, id });
    });
  try {
    await ask({ kind: 'open' });
  } catch (e) {
    worker.terminate();
    throw e;
  }
  return {
    query: async (sql, params) => (await ask({ kind: 'query', sql, params })) as never,
    batch: async (statements) => {
      await ask({ kind: 'batch', statements });
    },
    close: async () => {
      await ask({ kind: 'close' });
      worker.terminate();
    },
  };
}
