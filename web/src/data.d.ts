// Types for data.js, which stays plain JavaScript until the Repository interface replaces it (plan step 3.4).
// TypeScript reads this file instead of data.js, so the typed modules can use it now.
import type { Category, Config, Metric, Value, Values } from './types';

export interface Entry {
  day: string;
  values: Values;
  createdAt?: string;
  updatedAt?: string;
}
export interface TimelineEvent {
  id: number;
  day: string;
  title: string;
  text: string;
  tags: string[];
}
export interface CategoryWithSlot extends Category {
  /** 1–5: which category colour it uses; 0 for "Other". */
  slot: number;
}

export let CONFIG: Config;
export let entries: Record<string, Entry>;
/** Metric key → the earliest day it has a value. */
export let firstLogged: Record<string, string | undefined>;
export let events: TimelineEvent[];

export function setConfig(c: Config): void;
export function setEvents(list: TimelineEvent[]): void;
export function isMetric(key: string): boolean;
export function today(): string;
export function groupedMetrics(): { cat: CategoryWithSlot; metrics: Metric[] }[];
export function catStyle(c: CategoryWithSlot): string;
export function catOf(m: Metric): CategoryWithSlot;
export function colorOf(m: Metric): string;
export function catDot(): HTMLElement;
export function catHead(c: CategoryWithSlot, extra?: Node | null): HTMLElement;
export function nameOf(m: Pick<Metric, 'short' | 'label'>): string;
export function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T>;
export function reloadEntries(): Promise<void>;
export function indexFirstLogged(): void;
export function dataStart(metrics: Metric[], from: string): string | null;
export function valueOf(day: string, key: string): Value | undefined;
export function levelOf(m: Metric, v: Value): number;
export function numOf(day: string, m: Metric): number | undefined;
export function isYes(m: Metric, v: Value | undefined): boolean;
export function levelName(m: Metric, v: Value): string;
export function levelBreakdown(m: Metric, vals: Value[]): string;
export function isSkipped(day: string, m: Metric): boolean;
export function setSkipped(list: { day: string; metric: string }[]): void;
