/**
 * Turns a running step total, as a sensor or a poll delivers it, into what a live walk shows: how many steps, whether the person is walking
 * right now, and how fast (steps a minute). A step counter gives its steps in small bursts, not one by one, so the pace is worked out over a
 * short window and "walking" means steps came in recently. Plain code with the clock passed in, so it is easy to test.
 */

export interface TrackerOptions {
  /** No new steps for this long and the person counts as standing still. */
  quietMs?: number;
  /** The pace is taken over the steps of this much time. */
  windowMs?: number;
  /** A gap this long with this many steps in it is a catch-up (the app was in the background), not a burst of fast walking. */
  gapMs?: number;
  jump?: number;
}

export interface Pace {
  steps: number;
  walking: boolean;
  /** Steps a minute over the window; 0 when standing still. */
  cadence: number;
  lastStepAt: number;
}

/** Faster than this is not walking; it is a glitch. */
const MAX_CADENCE = 220;

export class StepTracker {
  private samples: { at: number; total: number }[] = [];
  private steps = 0;
  private lastStepAt = 0;
  private lastAt = 0;
  readonly quietMs: number;
  readonly windowMs: number;
  private readonly gapMs: number;
  private readonly jump: number;

  constructor(o: TrackerOptions = {}) {
    this.quietMs = o.quietMs ?? 4000;
    this.windowMs = o.windowMs ?? 10_000;
    this.gapMs = o.gapMs ?? 15_000;
    this.jump = o.jump ?? 20;
  }

  /** The steps counted since the walk began, as of `at` (ms). A total that goes down is read as a restart of the counter. */
  push(total: number, at: number) {
    const t = Math.max(0, Math.round(total));
    const gained = t - this.steps;
    if (gained < 0) {
      // The counter started again from zero: begin a fresh run from here.
      this.samples = [{ at, total: t }];
      this.steps = t;
      this.lastAt = at;
      return;
    }
    const catchUp = this.lastAt > 0 && at - this.lastAt > this.gapMs && gained > this.jump;
    this.steps = t;
    if (gained > 0 && !catchUp) {
      this.lastStepAt = at;
      this.samples.push({ at, total: t });
    } else if (catchUp) {
      // Steps taken while the app was out of sight count, but they say nothing about how fast the person walks now.
      this.samples = [{ at, total: t }];
    } else if (this.samples.length === 0) {
      this.samples.push({ at, total: t });
    }
    this.lastAt = at;
    this.samples = this.samples.filter((s) => at - s.at <= this.windowMs * 2);
  }

  /** What to show at `now`. */
  pace(now: number): Pace {
    const walking = this.lastStepAt > 0 && now - this.lastStepAt < this.quietMs;
    let cadence = 0;
    if (walking) {
      const recent = this.samples.filter((s) => now - s.at <= this.windowMs);
      // Start from the sample just before the window, so that a burst at its edge still has a length of time.
      const before = [...this.samples].reverse().find((s) => now - s.at > this.windowMs);
      const pts = before ? [before, ...recent] : recent;
      if (pts.length >= 2) {
        const first = pts[0];
        const last = pts[pts.length - 1];
        const span = Math.min(now, last.at + 1000) - first.at;
        if (span >= 1000) cadence = Math.min(MAX_CADENCE, Math.round(((last.total - first.total) / span) * 60_000));
      }
    }
    return { steps: this.steps, walking, cadence, lastStepAt: this.lastStepAt };
  }

  reset() {
    this.samples = [];
    this.steps = 0;
    this.lastStepAt = 0;
    this.lastAt = 0;
  }
}
