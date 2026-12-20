// What only the HTTP repository does: the requests it sends, the errors it reports, and telling the page whether the
// server can be reached. It left the contract tests in step 4.2 (its rules are lifestats.py's, tested in tests/), and
// goes in step 4.3, when the page moves to LocalRepository.
import { afterEach, expect, inject, test, vi } from 'vitest';
import { HttpRepository } from './http';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The API of the server test/api-server.mjs started, e.g. http://127.0.0.1:51234/api. */
    apiBase: string;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Answer every request with `response`, and keep what was asked. */
function answer(response: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response();
  });
  return calls;
}

test('a day is sent as JSON to its address, never from the cache', async () => {
  const calls = answer(() => Response.json({ day: '2026-01-02', values: { sleep: 7 } }));
  await new HttpRepository('/api').saveDay('2026-01-02', { sleep: 7 });
  expect(calls).toHaveLength(1);
  expect(calls[0]?.url).toBe('/api/entries/2026-01-02');
  expect(calls[0]?.init).toMatchObject({ method: 'PUT', cache: 'no-store', body: '{"values":{"sleep":7}}' });
  expect(calls[0]?.init.headers).toEqual({ 'Content-Type': 'application/json' });
});

test('a range of days goes in the query, and no range asks for every day', async () => {
  const calls = answer(() => Response.json([]));
  const repo = new HttpRepository('/api');
  await repo.getDays({ from: '2026-01-01', to: '2026-01-31' });
  await repo.getDays();
  expect(calls.map((c) => c.url)).toEqual(['/api/entries?from=2026-01-01&to=2026-01-31', '/api/entries']);
});

test("the server's own message is the error, or the status when it sent none", async () => {
  answer(() => Response.json({ error: 'sleep must be between 0 and 24' }, { status: 400 }));
  await expect(new HttpRepository().saveDay('2026-01-02', {})).rejects.toThrow('sleep must be between 0 and 24');
  answer(() => new Response('Bad gateway', { status: 502 }));
  await expect(new HttpRepository().getConfig()).rejects.toThrow('HTTP 502');
});

test('exports are downloaded from the server', () => {
  expect(new HttpRepository().exportUrl('entries.csv')).toBe('/api/export/entries.csv');
});

test('when the server cannot be reached, the error says so and the page is told; the next answer clears it', async () => {
  const told: boolean[] = [];
  const unreachable = new HttpRepository('http://127.0.0.1:1/api');
  const stop = unreachable.onConnectionChange((online) => told.push(online));
  await expect(unreachable.getConfig()).rejects.toThrow("can't reach the tracker server");
  expect(told).toEqual([false]);

  const reachable = new HttpRepository(inject('apiBase'));
  reachable.onConnectionChange((online) => told.push(online));
  await reachable.getConfig();
  expect(told).toEqual([false, true]);

  stop();
  await expect(unreachable.getConfig()).rejects.toThrow();
  expect(told).toEqual([false, true]);
});

test('a request for something the server does not have says what is wrong', async () => {
  const repo = new HttpRepository(inject('apiBase'));
  await expect(repo.updateEvent('424242', { day: '2026-01-02', title: 'x', text: '', tags: [] })).rejects.toThrow(
    'no such event',
  );
});
