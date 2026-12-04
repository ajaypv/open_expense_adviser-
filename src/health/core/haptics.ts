import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { NATIVE } from './util';

const KEY = 'h2ai.haptics';
const read = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
let on = read();

/** Small taps for buttons and tabs. Only on the phone, never fatal, and the user can turn them off. */
const run = (fn: () => Promise<void>) => { if (NATIVE && on) fn().catch(() => { /* no vibrator */ }); };

export const haptics = {
  enabled: () => on,
  set(v: boolean) {
    on = v;
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* blocked */ }
  },
  tap: () => run(() => Haptics.impact({ style: ImpactStyle.Light })),
  select: () => run(() => Haptics.selectionChanged()),
  success: () => run(() => Haptics.notification({ type: NotificationType.Success })),
  /** A firmer tap, for something that moves: the body sliding across, or the camera starting to zoom. */
  medium: () => run(() => Haptics.impact({ style: ImpactStyle.Medium })),
  /** A few light taps in a row, `gap` milliseconds apart: a swell, for a movement that has some length to it. */
  burst(count = 3, gap = 70) {
    for (let i = 0; i < count; i++) window.setTimeout(() => haptics.tap(), i * gap);
  },
};
