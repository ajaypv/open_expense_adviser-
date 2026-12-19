/**
 * The motivational quotes: a few JSON files in `quotes/` that ship inside the app, so they are there with no internet. Each file is one pack,
 * `{ "pack": "Strength", "quotes": [{ "id", "text", "author"? }] }`, and every file in the folder is picked up (add a file, or add to one, and
 * it is in the next build). They stand in for the AI's line of the day when that cannot be made (no key, no internet), and on Home they come
 * after it: swipe the line for the next quote, hold it to open them one after another with a voice. A quote that is not well formed is left
 * out, not shown.
 */
import { dayKey } from '../core/util';

export interface Quote { id: string; text: string; author?: string; pack: string }

/** The longest a quote can be and still sit in the space on Home; every quote is shown whole on the full page. */
export const HOME_MAX = 110;
const MIN = 12;
const MAX = 240;

type Pack = { pack?: unknown; quotes?: unknown };

/** The quotes in the files given, in file order, leaving out any that is not well formed or whose id came before. */
export function readPacks(files: Record<string, unknown>): Quote[] {
  const seen = new Set<string>();
  const out: Quote[] = [];
  for (const path of Object.keys(files).sort()) {
    const raw = files[path] as { default?: unknown } | null;
    const file = (raw && typeof raw === 'object' && 'default' in raw ? raw.default : raw) as Pack | null;
    if (!file || !Array.isArray(file.quotes)) continue;
    const pack = typeof file.pack === 'string' && file.pack.trim() ? file.pack.trim() : path.replace(/^.*\//, '').replace(/\.json$/, '');
    for (const q of file.quotes as Record<string, unknown>[]) {
      const id = typeof q?.id === 'string' ? q.id.trim() : '';
      const text = typeof q?.text === 'string' ? q.text.replace(/\s+/g, ' ').trim() : '';
      if (!id || seen.has(id) || text.length < MIN || text.length > MAX) continue;
      seen.add(id);
      const author = typeof q.author === 'string' && q.author.trim() ? q.author.trim() : undefined;
      out.push({ id, text, author, pack });
    }
  }
  return out;
}

export const QUOTES: Quote[] = readPacks(import.meta.glob('./quotes/*.json', { eager: true }));

const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
};

/** The quotes in an order that is the same all day and different from day to day (a shuffle seeded by the day). */
export function deckFor(day: string, quotes: Quote[] = QUOTES): Quote[] {
  const list = [...quotes];
  let seed = hash(day) || 1;
  const next = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 0x100000000;
  };
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Every quote in the order for `day`, and the same for the ones short enough to fit in the space on Home. */
export const todaysDeck = (day = dayKey(new Date())) => deckFor(day);
export const homeDeck = (day = dayKey(new Date())) => deckFor(day).filter((q) => q.text.length <= HOME_MAX);

const FALLBACK: Quote = { id: 'plain', text: 'A small walk still counts today.', pack: 'Movement' };

/** The quote that stands in for the AI's line on `day`: the first of that day's short ones. */
export const plainQuote = (day: string): Quote => homeDeck(day)[0] ?? FALLBACK;
