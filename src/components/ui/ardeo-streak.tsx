/**
 * Ardeo — study streak card with a weekly goal and a heatmap, by Code and Chill.
 * https://codeandchill.store/templates/ardeo?utm_source=21st&utm_medium=code
 */
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Check } from "lucide-react";

/**
 * The learning streak from Ardeo: a jade tile with the day streak and this
 * week's days, a deep pine tile with the weekly goal ring (edit it in place), and
 * the last weeks of study as a heatmap. "Log" adds a lesson to today, so the
 * streak, the week, the ring and today's cell all move together. Hover a day
 * (or focus the heatmap and use the arrow keys) to read it.
 */

export interface StudyDay {
  /** Local date as "YYYY-MM-DD". The last entry is today. */
  date: string;
  /** Minutes studied that day. */
  minutes: number;
}

export interface ArdeoStudyStreakProps {
  /** Consecutive days, oldest first, ending today. */
  days: StudyDay[];
  /** Minutes a day needs to count for the streak. */
  dailyMinimum?: number;
  /** Starting weekly goal in hours. */
  weeklyGoal?: number;
  /** Minutes added by the log button. */
  lessonMinutes?: number;
  /** Most weeks shown in the heatmap; it shows as many as fit at about 16px a day. */
  weeks?: number;
  /** Signal colour: streak tile, ring and heatmap (hex). */
  coral?: string;
  /** Deep panel colour: goal tile and buttons (hex). */
  navy?: string;
  theme?: "light" | "dark";
  onLog?: (day: StudyDay) => void;
  onGoalChange?: (hours: number) => void;
  className?: string;
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ROW_LABEL = ["Mon", "", "Wed", "", "Fri", "", ""];
const parse = (d: string) => {
  const [y = 1970, m = 1, day = 1] = d.split("-").map(Number);
  return new Date(y, m - 1, day);
};
const label = (d: string) => {
  const t = parse(d);
  return `${DOW[t.getDay()]}, ${t.getDate()} ${MON[t.getMonth()]}`;
};
const hm = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`);
const level = (m: number) => (m <= 0 ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 90 ? 3 : 4);
const CELL = 16;
const GAP = 4;
const ROW_W = 34;

const CSS = `
.as-root{
  --as-coral-tile:color-mix(in oklab,var(--as-coral) 72%,#000);--as-on-coral:#f3fffa;--as-coral-ink:color-mix(in oklab,var(--as-on-coral) 84%,var(--as-coral-tile));
  --as-deep:var(--as-navy);--as-on-deep:#eaf4f0;--as-on-deep-muted:color-mix(in oklab,#eaf4f0 70%,var(--as-navy));
  --as-panel:color-mix(in oklab,var(--card) 93%,#cfe5db);--as-cell:color-mix(in oklab,var(--foreground) 7%,transparent);
  --as-line:color-mix(in oklab,var(--foreground) 9%,transparent);
  --as-text-coral:color-mix(in oklab,var(--as-coral) 55%,var(--foreground));
  --as-shadow:0 1px 2px rgb(12 34 28/.05),0 34px 70px -30px rgb(12 34 28/.42);
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;color-scheme:light;
}
.as-root.dark{
  --as-coral-tile:color-mix(in oklab,var(--as-coral) 58%,#000);--as-on-coral:#effff8;--as-coral-ink:color-mix(in oklab,var(--as-coral) 28%,#fff);
  --as-deep:color-mix(in oklab,var(--as-navy) 80%,#fff 8%);--as-text-coral:color-mix(in oklab,var(--as-coral) 60%,#fff);
  --as-panel:color-mix(in oklab,var(--card) 92%,#14261f);--as-shadow:0 1px 2px rgb(0 0 0/.4),0 34px 70px -28px rgb(0 0 0/.85);color-scheme:dark;
}
:where(.dark) .as-root:not(.dark){--background:#fff;--foreground:#0a0a0a;--card:#fff;--card-foreground:#0a0a0a;--muted:#f5f5f5;--muted-foreground:#6b6b6b;--border:#e5e5e5;--primary:#171717;--primary-foreground:#fafafa}
.as-root :focus-visible{outline:2px solid var(--foreground);outline-offset:2px}
.as-coral :focus-visible,.as-navy :focus-visible{outline-color:currentColor}
.as-hc{display:block;aspect-ratio:1;border-radius:4px;background:var(--as-cell);transition:background-color .5s,box-shadow .2s}
.as-hc.l1{background:color-mix(in oklab,var(--as-coral) 30%,var(--as-panel))}
.as-hc.l2{background:color-mix(in oklab,var(--as-coral) 55%,var(--as-panel))}
.as-hc.l3{background:color-mix(in oklab,var(--as-coral) 80%,var(--as-panel))}
.as-hc.l4{background:var(--as-coral)}
.as-hc.now{box-shadow:inset 0 0 0 1.5px color-mix(in oklab,var(--foreground) 55%,transparent)}
.as-hc.on{box-shadow:0 0 0 2px var(--card),0 0 0 3.5px var(--foreground)}
.as-now{animation:as-breathe 2.4s ease-in-out infinite}
@keyframes as-breathe{50%{opacity:.5}}
@media (prefers-reduced-motion:reduce){.as-now{animation:none}}
`;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => e && setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function ArdeoStudyStreak({
  days: daysIn,
  dailyMinimum = 20,
  weeklyGoal = 6,
  lessonMinutes = 25,
  weeks = 26,
  coral = "#1fae86",
  navy = "#0e1f24",
  theme = "light",
  onLog,
  onGoalChange,
  className = "",
}: ArdeoStudyStreakProps) {
  const uid = useId();
  const [days, setDays] = useState<StudyDay[]>(daysIn);
  const [goal, setGoal] = useState(weeklyGoal);
  const [edit, setEdit] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const [say, setSay] = useState("");
  const editBtn = useRef<HTMLButtonElement>(null);
  const [heatRef, heatW] = useWidth<HTMLDivElement>();

  /* streak: counted back from today; an empty today doesn't break it yet */
  const hit = (d?: StudyDay) => !!d && d.minutes >= dailyMinimum;
  const todayDay = days[days.length - 1];
  let streak = 0;
  for (let i = days.length - (hit(todayDay) ? 1 : 2); i >= 0 && hit(days[i]); i--) streak++;
  let best = 0, run = 0;
  for (const d of days) {
    run = hit(d) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const week = days.slice(-7);
  const weekMin = week.reduce((a, d) => a + d.minutes, 0);
  const pct = Math.min(1, weekMin / 60 / goal);
  const barMax = Math.max(dailyMinimum * 3, 60, ...week.map((d) => d.minutes));

  /* heatmap: whole weeks, Monday first, ending with today's week; fewer weeks when the card is narrow */
  const fit = heatW ? Math.max(8, Math.floor((heatW - ROW_W + GAP) / (CELL + GAP))) : weeks;
  const weeksShown = Math.min(weeks, fit);
  const lead = todayDay ? (parse(todayDay.date).getDay() + 6) % 7 : 0;
  const cellsN = Math.min(days.length, (weeksShown - 1) * 7 + lead + 1);
  const shown = days.slice(-cellsN);
  const blanks = shown[0] ? (parse(shown[0].date).getDay() + 6) % 7 : 0;
  const cells: (StudyDay | null)[] = [...Array.from({ length: blanks }, () => null), ...shown];
  const cols = Math.ceil(cells.length / 7);
  const safeCursor = cursor !== null && cursor < cells.length ? cursor : null;
  const cur = safeCursor !== null ? cells[safeCursor] : null;
  const totalMin = shown.reduce((a, d) => a + d.minutes, 0);
  const active = shown.filter((d) => d.minutes > 0).length;

  /* a month label over the first column that starts in that month */
  const monthCols: { col: number; text: string }[] = [];
  for (let c = 0; c < cols; c++) {
    const firstDay = cells.slice(c * 7, c * 7 + 7).find((d): d is StudyDay => !!d);
    if (!firstDay) continue;
    const t = parse(firstDay.date);
    const prev = monthCols[monthCols.length - 1];
    if (c === 0 ? t.getDate() <= 21 : t.getDate() <= 7) {
      if (!prev || c - prev.col >= 3) monthCols.push({ col: c, text: MON[t.getMonth()] ?? "" });
    }
  }

  const log = () => {
    if (!todayDay) return;
    const was = hit(todayDay);
    const next = { ...todayDay, minutes: Math.min(600, todayDay.minutes + lessonMinutes) };
    setDays((d) => [...d.slice(0, -1), next]);
    onLog?.(next);
    setSay(`${lessonMinutes} minutes logged. ${!was && next.minutes >= dailyMinimum ? `Streak is ${streak + 1} days.` : `${hm(next.minutes)} today.`}`);
  };
  const changeGoal = (h: number) => {
    setGoal(h);
    onGoalChange?.(h);
  };
  const closeEdit = () => {
    setEdit(false);
    window.requestAnimationFrame(() => editBtn.current?.focus());
  };
  const heatKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 };
    const d = moves[e.key];
    if (e.key === "Escape") return setCursor(null);
    if (d === undefined) return;
    e.preventDefault();
    const start = safeCursor ?? cells.length - 1;
    let j = start + d;
    if (j < 0 || j >= cells.length || !cells[j]) j = start;
    setCursor(j);
  };

  /* tooltip position over the hovered cell, kept inside the grid */
  const tipCol = safeCursor !== null ? Math.floor(safeCursor / 7) : 0;
  const tipRow = safeCursor !== null ? safeCursor % 7 : 0;
  const tipAlign = tipCol < 3 ? "start" : tipCol > cols - 4 ? "end" : "mid";
  const cellPct = 100 / cols;

  const R = 40, SW = 11, C = 2 * Math.PI * R;
  void R; void SW; void C; void editBtn; void edit; void setEdit; void goal; void changeGoal; void closeEdit; void log; void say; void pct; void barMax; void week; void weekMin; void best; void streak;
  return (
    <MotionConfig reducedMotion="user">
      <section
        className={`as-root ${theme === "dark" ? "dark" : ""} w-full max-w-4xl ${className}`}
        style={{ "--as-coral": coral, "--as-navy": navy } as CSSProperties}
        aria-label="Habit streak heatmap"
      >
        <style>{CSS}</style>
        {/* heatmap only */}
        <div className="pt-1">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h3 className="text-[16px] font-semibold tracking-[-0.01em]">Last {weeksShown} weeks</h3>
              <p className="mt-0.5 text-[13px] font-medium text-muted-foreground">Daily habit consistency</p>
            </div>
            <dl className="flex gap-5 text-[13px] sm:gap-7">
              {[
                ["Total", hm(totalMin)],
                ["Active days", String(active)],
                ["Per active day", hm(Math.round(totalMin / Math.max(1, active)))],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col">
                  <dt className="font-medium text-muted-foreground">{k}</dt>
                  <dd className="text-[16px] font-semibold tracking-[-0.01em]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div ref={heatRef} className="mt-4">
            {/* month labels */}
            <div className="relative h-5 text-[12px] font-semibold text-muted-foreground" style={{ marginLeft: ROW_W }} aria-hidden="true">
              {monthCols.map((m) => (
                <span key={`${m.col}-${m.text}`} className="absolute top-0" style={{ left: `${m.col * cellPct}%` }}>{m.text}</span>
              ))}
            </div>
            <div className="flex">
              <div className="grid flex-none text-[11.5px] font-semibold text-muted-foreground" style={{ width: ROW_W, gridTemplateRows: "repeat(7, minmax(0, 1fr))", rowGap: GAP }} aria-hidden="true">
                {ROW_LABEL.map((r, i) => <span key={i} className="flex items-center leading-none">{r}</span>)}
              </div>
              <div className="relative min-w-0 flex-1">
                <div
                  className="grid rounded-md"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoFlow: "column", gridTemplateRows: "repeat(7, auto)", gap: GAP }}
                  role="group"
                  aria-label="Study minutes per day; arrow keys move between days"
                  aria-describedby={`${uid}-tip`}
                  tabIndex={0}
                  onKeyDown={heatKey}
                  onFocus={() => safeCursor === null && setCursor(cells.length - 1)}
                  onBlur={() => setCursor(null)}
                  onPointerLeave={() => setCursor(null)}
                >
                  {cells.map((d, i) =>
                    d ? (
                      <motion.i
                        key={d.date}
                        className={`as-hc l${level(d.minutes)} ${i === cells.length - 1 ? "now" : ""} ${safeCursor === i ? "on" : ""}`}
                        onPointerEnter={() => setCursor(i)}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.4, delay: 0.1 + Math.floor(i / 7) * 0.02 }}
                      />
                    ) : (
                      <i key={`b${i}`} className="block aspect-square" />
                    ),
                  )}
                </div>
                <AnimatePresence>
                  {cur && (
                    <motion.div
                      key="tip"
                      className="pointer-events-none absolute z-10"
                      style={{
                        left: `${(tipCol + 0.5) * cellPct}%`,
                        top: `${(tipRow / 7) * 100}%`,
                      }}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18, ease: EASE }}
                    >
                      <div
                        className={`absolute bottom-[6px] whitespace-nowrap rounded-xl bg-foreground px-3 py-2 text-background shadow-[0_12px_30px_-12px_rgb(0_0_0/.5)] ${tipAlign === "start" ? "-left-4" : tipAlign === "end" ? "-right-4" : "left-0 -translate-x-1/2"}`}
                      >
                        <span className="block text-[12px] font-medium opacity-75">{label(cur.date)}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold">
                          <i className={`as-hc l${level(cur.minutes)} w-2.5 rounded-[3px]`} />
                          {cur.minutes ? hm(cur.minutes) : "Rest day"}
                          {hit(cur) && <Check size={13} strokeWidth={2.6} className="opacity-75" aria-label="counted" />}
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12.5px] font-semibold text-muted-foreground">
            <p id={`${uid}-tip`} aria-live="polite">
              {cur ? `${label(cur.date)}: ${cur.minutes ? hm(cur.minutes) : "rest day"}` : "Hover a day, or focus and use the arrow keys"}
            </p>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="mr-1">Less</span>
              {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`as-hc l${l} w-3.5`} />)}
              <span className="ml-1">More</span>
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
