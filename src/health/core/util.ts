import { Capacitor } from '@capacitor/core';
import { getClockFormat } from './clockFormat';

export const NATIVE = Capacitor.isNativePlatform();
/**
 * `?demo` in a desktop browser swaps in fake data so the screens can be previewed, and `?demo&empty` previews a connected phone with
 * nothing in it yet. Development only: production builds have no way to turn it on, and Android never does.
 */
// `location` is missing where there is no page (a test that renders to a string), and then there is no demo.
const QUERY = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const DEMO = import.meta.env.DEV && !NATIVE && QUERY.has('demo');
export const EMPTY = DEMO && QUERY.has('empty');

export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const DAY = 86_400_000;
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const dayKey = (d: Date | string) => {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: getClockFormat() === '12h' });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: getClockFormat() === '12h' });
export const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const r0 = (v: number) => Math.round(v).toLocaleString();

export function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 2) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} days ago`;
}

export const prettify = (s: string) => {
  const t = s.replace(/([A-Z])/g, ' $1').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Run async jobs a few at a time: Health Connect rate-limits apps that fire too many reads at once. */
export async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
