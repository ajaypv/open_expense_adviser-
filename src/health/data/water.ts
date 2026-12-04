/** Water drunk, in millilitres a day, kept on the phone. */
const KEY = 'h2ai.water';
export const WATER_STEP = 250;
export const WATER_GOAL = 2000;

type Log = Record<string, number>;
const read = (): Log => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Log; } catch { return {}; }
};

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const waterOn = (d: Date) => read()[keyOf(d)] ?? 0;

export function addWater(d: Date, ml: number) {
  const log = read();
  const k = keyOf(d);
  log[k] = Math.max(0, (log[k] ?? 0) + ml);
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
}

/** The earliest day with water logged, or null when none has been. */
export function firstWaterDay(): Date | null {
  const log = read();
  const days = Object.keys(log).filter((k) => (log[k] ?? 0) > 0).sort();
  if (!days.length) return null;
  const [y, m, d] = days[0].split('-').map(Number);
  return new Date(y, m - 1, d);
}
