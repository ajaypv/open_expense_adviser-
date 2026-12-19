/**
 * Live walking: steps as they happen, with how fast the person is walking. Two places the steps can come from:
 *
 *  - "phone": the step counter sensor of the phone, through the Capgo pedometer plugin. It reports steps as they happen and counts the steps
 *    taken while the app was out of sight when it comes back. It works only while the app is open, and gives steps and nothing else on Android,
 *    so the pace, speed, distance and calories are worked out here.
 *  - "health": a watch or band. These do not offer live steps to other apps; they send them to Health Connect when they sync, so this asks
 *    Health Connect for today's steps every 15 seconds while the screen is open and shows what has arrived.
 *
 * (Google Fit's own live sensors are not an option: the Fit APIs close at the end of 2026, and Health Connect cannot push updates to an app.)
 * With `?demo` in a browser the steps are made up, so the screen can be previewed.
 */
import { DEMO, NATIVE, errText, num, startOfDay } from '../core/util';
import { Health } from './health';
import { StepTracker } from './stepTracker';
import { currentWalking } from './walking';
import { KCAL_PER_10K_STEPS, WALK_STEPS } from './weightPlan';

export type LiveSource = 'phone' | 'health';
export type Phase = 'idle' | 'starting' | 'live' | 'blocked' | 'unavailable' | 'error';

export interface LiveSnapshot {
  phase: Phase;
  source: LiveSource;
  /** One line: where the steps come from, or why there are none. */
  note: string;
  /** Steps since the walk began. */
  steps: number;
  walking: boolean;
  /** Steps a minute right now; 0 when standing still. */
  cadence: number;
  startedAt: number | null;
  /** Steps today, including the walk. */
  today: number;
  /** The numbers are made up (the demo). */
  simulated: boolean;
}

/** An average step is about 0.75 m (the length depends on height, which the app does not know). */
export const STRIDE_M = 0.75;
export const KCAL_PER_STEP = KCAL_PER_10K_STEPS / WALK_STEPS;
export const POLL_MS = 15_000;

export const distanceM = (steps: number) => steps * STRIDE_M;
export const speedKmh = (cadence: number) => (cadence * STRIDE_M * 60) / 1000;
export const kcalOf = (steps: number) => steps * KCAL_PER_STEP;

/** The part of the pedometer plugin used here. */
export interface PedometerApi {
  isAvailable(): Promise<{ stepCounting: boolean }>;
  checkPermissions(): Promise<{ activityRecognition: string }>;
  requestPermissions(): Promise<{ activityRecognition: string }>;
  startMeasurementUpdates(): Promise<void>;
  stopMeasurementUpdates(): Promise<void>;
  addListener(event: 'measurement', cb: (e: { numberOfSteps?: number }) => void): Promise<{ remove(): Promise<void> }>;
}

export interface Deps {
  native: boolean;
  demo: boolean;
  now(): number;
  pedometer(): Promise<PedometerApi>;
  /** Today's steps so far, from Health Connect. */
  todaySteps(): Promise<number>;
  /** Today's steps already counted before this walk began, from the walking card's data. */
  baseToday(): number;
}

async function readTodaySteps(): Promise<number> {
  const now = new Date();
  const res = await Health.queryAggregated({ dataType: 'steps', startDate: startOfDay(now).toISOString(), endDate: now.toISOString(), bucket: 'day', aggregation: 'sum' });
  return Math.round(res.samples.reduce((a, s) => a + (num(s.value) ? s.value : 0), 0));
}

const realDeps: Deps = {
  native: NATIVE,
  demo: DEMO,
  now: () => Date.now(),
  pedometer: async () => (await import('@capgo/capacitor-pedometer')).CapacitorPedometer as unknown as PedometerApi,
  todaySteps: readTodaySteps,
  baseToday: () => {
    const w = currentWalking();
    if (!w) return 0;
    return w.days[w.days.length - 1]?.steps ?? w.hourly.reduce<number>((a, v) => a + (v ?? 0), 0);
  },
};

const IDLE: LiveSnapshot = { phase: 'idle', source: 'phone', note: '', steps: 0, walking: false, cadence: 0, startedAt: null, today: 0, simulated: false };

export class LiveWalk {
  private snap: LiveSnapshot = IDLE;
  private readonly listeners = new Set<() => void>();
  private tracker = new StepTracker();
  private stopSource: (() => Promise<void> | void) | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private token = 0;
  private baseToday = 0;
  /** For a watch, today's total as Health Connect gave it; the walk's steps are what came after the first reading. */
  private healthToday: number | null = null;

  private readonly deps: Deps;

  constructor(deps: Deps = realDeps) {
    this.deps = deps;
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  getSnapshot = () => this.snap;

  private set(patch: Partial<LiveSnapshot>) {
    const next = { ...this.snap, ...patch };
    if ((Object.keys(next) as (keyof LiveSnapshot)[]).every((k) => next[k] === this.snap[k])) return;
    this.snap = next;
    for (const f of this.listeners) f();
  }

  /** The numbers for `now`, from the tracker. */
  private refresh() {
    const p = this.tracker.pace(this.deps.now());
    this.set({ steps: p.steps, walking: p.walking, cadence: p.cadence, today: this.healthToday ?? this.baseToday + p.steps });
  }

  private feed(total: number, mine: number) {
    if (mine !== this.token) return;
    this.tracker.push(total, this.deps.now());
    this.refresh();
  }

  /** Begin a walk from `source`. A walk that was on is ended first. */
  async start(source: LiveSource): Promise<void> {
    const mine = ++this.token;
    await this.teardown();
    if (mine !== this.token) return;
    this.tracker = source === 'health' ? new StepTracker({ quietMs: POLL_MS * 2 + 2000, windowMs: POLL_MS * 3, gapMs: 60_000 }) : new StepTracker();
    this.baseToday = this.deps.baseToday();
    this.healthToday = null;
    this.snap = { ...IDLE, phase: 'starting', source, note: 'Starting…', today: this.baseToday };
    for (const f of this.listeners) f();
    try {
      const stopper = this.deps.demo ? this.simulate(mine) : source === 'phone' ? await this.fromPhone(mine) : await this.fromHealth(mine);
      if (mine !== this.token) {
        await stopper?.();
        return;
      }
      if (!stopper) return; // the reason is already in the snapshot
      this.stopSource = stopper;
      this.ticker = setInterval(() => this.refresh(), 1000);
    } catch (e) {
      if (mine === this.token) this.set({ phase: 'error', note: errText(e) });
    }
  }

  /** End the walk. What was counted stays on screen until the next one begins. */
  async stop(): Promise<void> {
    this.token++;
    await this.teardown();
    if (this.snap.phase === 'live' || this.snap.phase === 'starting') this.set({ phase: 'idle', walking: false, cadence: 0, note: 'Stopped.' });
  }

  private async teardown() {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    const s = this.stopSource;
    this.stopSource = null;
    try {
      await s?.();
    } catch {
      /* the sensor is already gone */
    }
  }

  private async fromPhone(mine: number): Promise<(() => Promise<void>) | null> {
    if (!this.deps.native) {
      this.set({ phase: 'unavailable', note: 'Counting live from the phone needs the Android app.' });
      return null;
    }
    const p = await this.deps.pedometer();
    if (!(await p.isAvailable()).stepCounting) {
      this.set({ phase: 'unavailable', note: 'This phone has no step counter. Try "Watch or band".' });
      return null;
    }
    let perm = await p.checkPermissions();
    if (perm.activityRecognition !== 'granted') perm = await p.requestPermissions();
    if (perm.activityRecognition !== 'granted') {
      this.set({ phase: 'blocked', note: 'Allow "Physical activity" for this app in your phone settings to count steps live.' });
      return null;
    }
    const handle = await p.addListener('measurement', (e) => this.feed(e.numberOfSteps ?? 0, mine));
    await p.startMeasurementUpdates();
    this.set({ phase: 'live', note: 'Live from your phone’s step counter.', startedAt: this.deps.now() });
    return async () => {
      await handle.remove();
      await p.stopMeasurementUpdates();
    };
  }

  private async fromHealth(mine: number): Promise<() => void> {
    const first = await this.deps.todaySteps();
    this.healthToday = first;
    this.set({ phase: 'live', note: 'From your watch or band through Health Connect. It updates when the watch syncs.', startedAt: this.deps.now(), today: first });
    const poll = async () => {
      try {
        const total = await this.deps.todaySteps();
        if (mine !== this.token) return;
        this.healthToday = total;
        this.feed(Math.max(0, total - first), mine);
      } catch {
        /* the next poll tries again */
      }
    };
    const id = setInterval(() => void poll(), POLL_MS);
    return () => clearInterval(id);
  }

  /** Made-up steps for the demo: twelve seconds of walking, six of standing still, over and over. */
  private simulate(mine: number): () => void {
    this.set({ phase: 'live', simulated: true, note: 'Demo: these steps are made up.', startedAt: this.deps.now() });
    let total = 0;
    let n = 0;
    const id = setInterval(() => {
      n++;
      if (n % 18 < 12) total += n % 3 === 0 ? 1 : 2;
      this.feed(total, mine);
    }, 1000);
    return () => clearInterval(id);
  }
}

export const liveWalk = new LiveWalk();

const SOURCE_KEY = 'h2ai.walk.source';
export const walkSource = {
  get: (): LiveSource => {
    try {
      return localStorage.getItem(SOURCE_KEY) === 'health' ? 'health' : 'phone';
    } catch {
      return 'phone';
    }
  },
  set: (v: LiveSource) => {
    try {
      localStorage.setItem(SOURCE_KEY, v);
    } catch {
      /* blocked */
    }
  },
};

/** Keeps the screen on while a walk is shown, where the phone allows it. Returns the function that lets go. */
export async function keepScreenOn(): Promise<() => void> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    const lock = await nav.wakeLock?.request('screen');
    return () => void lock?.release().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}
