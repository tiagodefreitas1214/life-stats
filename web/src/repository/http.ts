// The Repository over the Life Stats server's JSON API (README "API"). The only module allowed to call fetch: ESLint
// stops any other, so the page can move to local storage in Phase 4 by swapping this one class.
import { t } from '../i18n';
import type { Config, Values } from '../types';
import type { Entry, EventDraft, ExportKind, Repository, Settings, Skip, TimelineEvent } from './types';

/** Told whether the server answered: false when it can't be reached, true again on the next answer. */
export type ConnectionListener = (online: boolean) => void;

export class HttpRepository implements Repository {
  private readonly listeners = new Set<ConnectionListener>();

  /** `base` is where the API lives: '/api' on the page, a full URL in tests. */
  constructor(private readonly base = '/api') {}

  /** Follow whether the server can be reached (the page's offline banner). Returns how to stop. */
  onConnectionChange(listener: ConnectionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getConfig() {
    return this.call<Config>('GET', '/config');
  }
  getSettings() {
    return this.call<Settings>('GET', '/settings');
  }
  saveSettings(changes: Settings) {
    return this.call<Settings>('PUT', '/settings', changes);
  }

  getDays(range: { from?: string; to?: string } = {}) {
    const query = new URLSearchParams();
    if (range.from) query.set('from', range.from);
    if (range.to) query.set('to', range.to);
    const q = query.toString();
    return this.call<Entry[]>('GET', '/entries' + (q ? '?' + q : ''));
  }
  saveDay(day: string, values: Values) {
    return this.call<Entry>('PUT', '/entries/' + day, { values });
  }
  async deleteDay(day: string) {
    await this.call('DELETE', '/entries/' + day);
  }

  // The server numbers its events; the page knows them by text ids (ADR 0013).
  async listEvents() {
    return (await this.call<ServerEvent[]>('GET', '/events')).map(textId);
  }
  async createEvent(draft: EventDraft) {
    return textId(await this.call<ServerEvent>('POST', '/events', draft));
  }
  async updateEvent(id: string, draft: EventDraft) {
    return textId(await this.call<ServerEvent>('PUT', '/events/' + encodeURIComponent(id), draft));
  }
  async deleteEvent(id: string) {
    await this.call('DELETE', '/events/' + encodeURIComponent(id));
  }

  listSkipped() {
    return this.call<Skip[]>('GET', '/skipped');
  }
  skip(day: string, metrics: string[]) {
    return this.call<Skip[]>('POST', '/skipped', { day, metrics });
  }
  unskip(day: string, metric: string) {
    return this.call<Skip[]>('DELETE', '/skipped/' + day + '/' + encodeURIComponent(metric));
  }

  exportUrl(kind: ExportKind) {
    return this.base + '/export/' + kind;
  }

  /**
   * One request. Errors carry the server's own message (it is written for the user), or "HTTP <status>" when it
   * sent none, or "can't reach the tracker server" (in the page's language) when nothing answered.
   */
  private async call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(this.base + path, {
        method,
        cache: 'no-store',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      this.tell(false);
      throw new Error(t('app.unreachable'), { cause: e });
    }
    this.tell(true);
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) throw new Error(errorText(data) || 'HTTP ' + res.status);
    return data as T;
  }

  private tell(online: boolean) {
    for (const listener of this.listeners) listener(online);
  }
}

/** An event as lifestats.py sends it, numbered. */
type ServerEvent = Omit<TimelineEvent, 'id'> & { id: number };
const textId = (e: ServerEvent): TimelineEvent => ({ ...e, id: String(e.id) });

/** The server's `{"error": "..."}` message, if it sent one. */
function errorText(data: unknown): string | null {
  if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') return data.error;
  return null;
}
