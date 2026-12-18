import { useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useLive } from "../../../ui/liveContext";
import { useSway } from "../../../ui/useSway";
import {
  COLUMNS,
  idleLean,
  leanFor,
  stepLean,
  surfaceLine,
  waveLine,
  type Lean,
} from "../../../ui/waterSurface";

/** The bottle's own drawing space. The water lives in the box X0..X0+W by Y0..Y0+H (the body and shoulder); the neck and cap are above it. */
const X0 = 14;
const W = 72;
const Y0 = 36;
const H = 142;
/** How deep the water is, at most, as a share of the box: a full bottle still has a little air under the cap. */
const FULL = 0.9;
const TICKS = 8;
const BUBBLES = 7;

const BODY =
  "M40 16V34C40 48 14 50 14 70V160Q14 178 32 178H68Q86 178 86 160V70C86 50 60 48 60 34V16Z";

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
const num = (n: number) => n.toFixed(1);
const depthOf = (ml: number, goal: number) =>
  ml <= 0 ? 0 : clamp(0.025 + (ml / goal) * (FULL - 0.025), 0, FULL) * H;
const motionAllowed = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches ===
    true;

interface Bubble {
  x: number;
  y: number;
  r: number;
  rise: number;
  drift: number;
  born: number;
}

/**
 * A bottle that holds the day's water, drawn with the same water as the bar on the Money home: the surface stays level against the world as
 * the phone is tilted, so the water runs to the low side; it rocks when the phone is pushed and is shaken into bigger waves, and rides small
 * waves of its own. When more water is added the cap lifts, a stream runs in and bubbles rise as the level springs up; taking some away lets
 * it sink. With no sensor it sways a little by itself; with reduced motion it stands still, at the level. It is a picture: the figures are
 * written beside it.
 */
export function WaterBottle({
  ml,
  goal,
  className,
  animation = "ambient",
}: {
  ml: number;
  goal: number;
  className?: string;
  animation?: "ambient" | "on-change" | "static";
}) {
  const box = useRef<HTMLSpanElement>(null);
  const water = useRef<SVGPolygonElement>(null);
  const foam = useRef<SVGPolylineElement>(null);
  const ripple = useRef<SVGPolylineElement>(null);
  const cap = useRef<SVGGElement>(null);
  const stream = useRef<SVGRectElement>(null);
  const bubbles = useRef<(SVGCircleElement | null)[]>([]);
  const now = useRef({ ml, goal });
  now.current = { ml, goal };
  const id = useId().replace(/:/g, "");
  // On a card that is not in view the water just stands at its level.
  const live = useLive();
  const reduced = useReducedMotion();
  const [animating, setAnimating] = useState(true);
  const levelRef = useRef(0);
  const lastMlRef = useRef(ml);

  useEffect(() => {
    if (animation !== "on-change") return;
    if (!live || reduced) {
      setAnimating(false);
      return;
    }
    setAnimating(true);
    const timer = window.setTimeout(() => setAnimating(false), 4500);
    return () => window.clearTimeout(timer);
  }, [animation, ml, goal, live, reduced]);

  // With no motion (or no animation frames) the water is just a level, drawn once and again whenever it changes.
  useEffect(() => {
    if (animation !== "static" && live && !reduced && motionAllowed()) return;
    const d = depthOf(ml, goal);
    levelRef.current = d;
    lastMlRef.current = ml;
    const y = Y0 + H - d;
    water.current?.setAttribute(
      "points",
      `${X0},${y} ${X0 + W},${y} ${X0 + W},${Y0 + H} ${X0},${Y0 + H}`,
    );
    foam.current?.setAttribute("points", `${X0},${y} ${X0 + W},${y}`);
  }, [ml, goal, live, reduced, animation]);

  useEffect(() => {
    if (animation !== "on-change" || animating) return;
    const depth = depthOf(now.current.ml, now.current.goal);
    levelRef.current = depth;
    lastMlRef.current = now.current.ml;
    const y = Y0 + H - depth;
    water.current?.setAttribute(
      "points",
      `${X0},${y} ${X0 + W},${y} ${X0 + W},${Y0 + H} ${X0},${Y0 + H}`,
    );
    foam.current?.setAttribute("points", `${X0},${y} ${X0 + W},${y}`);
    ripple.current?.setAttribute("points", "");
    cap.current?.removeAttribute("transform");
    stream.current?.setAttribute("opacity", "0");
    bubbles.current.forEach((bubble) => bubble?.setAttribute("opacity", "0"));
  }, [animation, animating]);

  useSway(box, {
    active: live && !reduced && (animation === "ambient" || (animation === "on-change" && animating)),
    idle: false,
    setup: () => {
      let level = animation === "on-change" ? levelRef.current : 0;
      let vel = 0;
      let lean: Lean = { angle: 0, speed: 0 };
      let last = 0;
      let began = false;
      let lastMl = animation === "on-change" ? lastMlRef.current : now.current.ml;
      let pourUntil = -10;
      let kick = 0;
      const flying: Bubble[] = [];
      return ({ shake, seconds, sensors }) => {
        const dt = last ? Math.min(seconds - last, 0.1) : 1 / 60;
        last = seconds;
        const { ml: now_ml, goal: now_goal } = now.current;
        if (!began) {
          began = true;
          // The first time it shows, the water is poured in and thrown to one side.
          const pouringIn = animation === "ambient" || now_ml > lastMl || (level === 0 && now_ml > 0);
          lean = { angle: 0, speed: pouringIn ? 1.8 : 0 };
          if (pouringIn) pourUntil = seconds + 0.9;
        }
        if (now_ml > lastMl) {
          pourUntil = seconds + 0.9;
          lean = { angle: lean.angle, speed: lean.speed + 1.4 };
          kick = Math.min(kick + 2.2, 4);
          for (let i = 0; i < BUBBLES; i++) {
            flying.push({
              x: X0 + 14 + Math.random() * (W - 28),
              y: Y0 + H - 6,
              r: 1.2 + Math.random() * 2,
              rise: 26 + Math.random() * 30,
              drift: (Math.random() - 0.5) * 8,
              born: seconds + Math.random() * 0.5,
            });
          }
        } else if (now_ml < lastMl) {
          lean = { angle: lean.angle, speed: lean.speed - 0.9 };
        }
        lastMl = now_ml;
        lastMlRef.current = now_ml;
        kick *= Math.pow(0.15, dt);

        // The level springs to where it should be: up a little past it and back, as poured water does.
        const goalDepth = depthOf(now_ml, now_goal);
        const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
        for (let k = 0; k < steps; k++) {
          const h = dt / steps;
          vel += (70 * (goalDepth - level) - 9 * vel) * h;
          level = Math.max(0, level + vel * h);
        }
        levelRef.current = level;

        const target =
          (sensors.live
            ? leanFor(sensors.roll, sensors.push)
            : idleLean(seconds)) +
          Math.sin(seconds * 17) * 0.2 * shake;
        lean = stepLean(lean, target, dt);
        const swell =
          0.9 + Math.min(Math.abs(lean.speed), 2.5) * 1.1 + shake * 3 + kick;
        const line = surfaceLine(
          W,
          H,
          Math.min(level, H),
          clamp(lean.angle, -0.9, 0.9),
        );
        const ys = waveLine(line, H, seconds, swell);

        const top = ys.map(
          (y, i) => `${num(X0 + (i / COLUMNS) * W)},${num(Y0 + y)}`,
        );
        water.current?.setAttribute(
          "points",
          `${top.join(" ")} ${X0 + W},${Y0 + H} ${X0},${Y0 + H}`,
        );
        foam.current?.setAttribute("points", top.join(" "));
        ripple.current?.setAttribute(
          "points",
          ys
            .map(
              (y, i) =>
                `${num(X0 + (i / COLUMNS) * W)},${num(Math.min(Y0 + H, Y0 + y + 3.5))}`,
            )
            .join(" "),
        );

        // The cap lifts and tips while it is poured, and a thin stream comes down to the surface.
        const pouring =
          clamp((pourUntil - seconds) / 0.25, 0, 1) *
          clamp((pourUntil - seconds + 0.9) / 0.2, 0, 1);
        cap.current?.setAttribute(
          "transform",
          `translate(${num(pouring * 12)} ${num(-pouring * 15)}) rotate(${num(pouring * 24)} 50 16)`,
        );
        const surfaceY = Y0 + ys[COLUMNS >> 1];
        const run = clamp((pourUntil - seconds) / 0.7, 0, 1);
        stream.current?.setAttribute(
          "height",
          num(Math.max(0, surfaceY + 2 - -16)),
        );
        stream.current?.setAttribute(
          "opacity",
          num(pouring > 0.6 ? Math.min(1, run * 1.4) : 0),
        );

        for (let i = 0; i < BUBBLES; i++) {
          const el = bubbles.current[i];
          const b = flying[i];
          if (!el) continue;
          if (!b || seconds < b.born) {
            el.setAttribute("opacity", "0");
            continue;
          }
          const age = seconds - b.born;
          const y = b.y - Math.min(age * b.rise, b.y - surfaceY);
          const reached = b.y - age * b.rise <= surfaceY + 1;
          if (reached) {
            el.setAttribute("opacity", "0");
            if (age > 4) flying.splice(i, 1);
            continue;
          }
          el.setAttribute(
            "cx",
            num(b.x + Math.sin(age * 3 + i) * b.drift * 0.3),
          );
          el.setAttribute("cy", num(y));
          el.setAttribute("r", num(b.r));
          el.setAttribute("opacity", num(0.7 * Math.min(1, age * 4)));
        }
        if (flying.length > BUBBLES) flying.splice(0, flying.length - BUBBLES);
      };
    },
  });

  const filled = Math.round(clamp(ml / goal, 0, 1) * TICKS * 100) / 100;
  return (
    <span ref={box} aria-hidden="true" className="inline-block shrink-0">
      <svg
        data-water-bottle
        viewBox="0 -18 100 198"
        className={className ?? "h-44 w-auto"}
        overflow="visible"
      >
        <defs>
          <linearGradient id={`${id}-w`} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0"
              style={{
                stopColor: "color-mix(in oklab, var(--h-water) 72%, var(--surface-2))",
              }}
            />
            <stop offset="0.55" style={{ stopColor: "var(--h-water)" }} />
            <stop
              offset="1"
              style={{
                stopColor: "color-mix(in oklab, var(--h-water) 88%, var(--ink))",
              }}
            />
          </linearGradient>
          <clipPath id={`${id}-b`}>
            <path d={BODY} />
          </clipPath>
        </defs>
        {/* The empty glass, then the water in it, then the lines of the glass over the water. */}
        <path d={BODY} style={{ fill: "color-mix(in srgb, var(--h-water) 10%, var(--surface-2))" }} />
        <g clipPath={`url(#${id}-b)`}>
          <polygon ref={water} fill={`url(#${id}-w)`} />
          {Array.from({ length: BUBBLES }, (_, i) => (
            <circle
              key={i}
              ref={(el) => void (bubbles.current[i] = el)}
              r="2"
              cx="0"
              cy="0"
              fill="white"
              fillOpacity="0.55"
              opacity="0"
            />
          ))}
          <polyline
            ref={ripple}
            fill="none"
            stroke="white"
            strokeOpacity="0.2"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <polyline
            ref={foam}
            fill="none"
            stroke="white"
            strokeOpacity="0.7"
            strokeWidth="1.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
        <path
          d="M22 76V150"
          fill="none"
          stroke="white"
          strokeOpacity="0.45"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d={BODY}
          fill="none"
          style={{ stroke: "color-mix(in srgb, var(--h-water) 60%, var(--ink))" }}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Marks up the right, one for each glass: lit as far as today's water has come. */}
        {Array.from({ length: TICKS }, (_, k) => {
          const y = Y0 + H - ((k + 1) / TICKS) * FULL * H;
          return (
            <path
              key={k}
              d={`M90 ${num(y)}H${k === TICKS - 1 ? 98 : 95}`}
              strokeWidth="2"
              strokeLinecap="round"
              style={{
                stroke:
                  filled >= k + 1 - 0.001
                    ? "var(--h-water)"
                    : "color-mix(in srgb, var(--ink) 30%, transparent)",
              }}
            />
          );
        })}
        <rect
          ref={stream}
          data-pour
          x="47.5"
          y="-16"
          width="5"
          height="0"
          rx="2.5"
          opacity="0"
          fill={`url(#${id}-w)`}
        />
        <g ref={cap}>
          <rect
            x="37"
            y="2"
            width="26"
            height="15"
            rx="4"
            style={{ fill: "var(--h-water)" }}
          />
          <path
            d="M42 6V13M50 6V13M58 6V13"
            stroke="white"
            strokeOpacity="0.35"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </span>
  );
}
