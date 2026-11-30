"use client";

import { useEffect, useState } from "react";

/** Shown at least this long, so it doesn't flash on fast loads. */
const MIN_MS = 1500;
/** Lines may tick to OK one after another, at most this often, so fast
 *  loads still read as a sequence. A line never shows OK before its step
 *  has really finished. */
const FIRST_TICK_MS = 550;
const TICK_GAP_MS = 320;
/** Give up waiting and show the app anyway after this long. */
const MAX_MS = 15000;
/** Length of the fade-out (matches .boot-leave in globals.css). */
const LEAVE_MS = 650;

export type BootStep = { label: string; done: boolean };

/**
 * Full-screen loading screen for the first load. Each line is a real
 * loading step and ticks off when it actually finishes.
 */
export default function BootScreen({ steps: realSteps }: { steps: BootStep[] }) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [gone, setGone] = useState(false);
  /** How many lines are allowed to show OK yet. */
  const [revealed, setRevealed] = useState(0);

  useEffect(() => {
    const a = setTimeout(() => setMinElapsed(true), MIN_MS);
    const b = setTimeout(() => setTimedOut(true), MAX_MS);
    const ticks = realSteps.map((_, i) =>
      setTimeout(() => setRevealed(i + 1), FIRST_TICK_MS + i * TICK_GAP_MS),
    );
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      ticks.forEach(clearTimeout);
    };
    // Timers are set once, on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Done = finished for real AND its turn to tick has come.
  const steps = realSteps.map((s, i) => ({ ...s, done: s.done && i < revealed }));
  const allDone = steps.every((s) => s.done);
  const leaving = (allDone && minElapsed) || timedOut;

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setGone(true), LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  if (gone) return null;

  const doneCount = steps.filter((s) => s.done).length;
  const pct = leaving ? 100 : Math.round((doneCount / steps.length) * 100);
  const active = steps.findIndex((s) => !s.done);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading GeoSentinel"
      className={`fixed inset-0 z-50 grid place-items-center bg-[var(--background)] font-mono ${
        leaving ? "boot-leave" : ""
      }`}
    >
      {/* Screen-edge corner ticks, like the panel sections. */}
      <div
        className="ui-corners pointer-events-none absolute inset-6"
        style={{ "--s": "22px" } as React.CSSProperties}
      />

      <div className="w-[min(440px,86vw)]">
        <Reticle />

        <h1
          className="boot-in mt-8 text-[44px] font-light leading-none tracking-[0.06em] text-slate-50"
          style={{ animationDelay: "120ms", letterSpacing: "3px" }}
        >
          GEOSENTINEL
        </h1>
        <p
          className="boot-in mt-3 text-[11px] uppercase tracking-[0.08em] text-[var(--ui-muted)]"
          style={{ animationDelay: "220ms" }}
        >
          Find and outline objects in satellite imagery
        </p>

        <ul className="mt-10 flex flex-col gap-3 text-[13px] uppercase">
          {steps.map((s, i) => {
            const isActive = i === active && !leaving;
            return (
              <li
                key={s.label}
                className="boot-in flex items-baseline gap-2"
                style={{ animationDelay: `${380 + i * 120}ms` }}
              >
                <span className="text-[var(--ui-muted)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="ui-sep">{"//"}</span>
                <span className={s.done ? "text-slate-100" : "text-[var(--ui-muted)]"}>
                  {s.label}
                </span>
                <span className="mx-1 flex-1 -translate-y-[3px] border-b border-dotted border-[var(--ui-line-strong)]" />
                <span
                  className={`w-10 text-right ${
                    s.done
                      ? "text-[var(--ui-green)]"
                      : isActive
                        ? "text-[var(--ui-amber)]"
                        : "text-[var(--ui-dim)]"
                  }`}
                >
                  {s.done ? "OK" : isActive ? <Dots /> : "WAIT"}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="boot-in mt-9" style={{ animationDelay: `${380 + steps.length * 120}ms` }}>
          <div className="h-[2px] bg-white/10">
            <div
              className="h-full bg-[var(--ui-amber)] transition-[width] duration-700 ease-out"
              style={{ width: `${Math.max(pct, 4)}%` }}
            />
          </div>
          <div className="mt-2.5 flex justify-between text-[11px] text-[var(--ui-muted)]">
            <span>
              STATUS <span className="ui-sep">{"//"}</span>{" "}
              <span className={leaving ? "text-[var(--ui-green)]" : ""}>
                {leaving ? "READY" : "LOADING"}
              </span>
            </span>
            <span className="tabular-nums text-slate-300">{pct}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Crosshair that draws itself in, with a slowly turning dashed ring. */
function Reticle() {
  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16 text-[var(--ui-amber)]" aria-hidden>
      <g className="boot-spin">
        <circle
          cx="40"
          cy="40"
          r="30"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeDasharray="3 5"
        />
      </g>
      <circle
        cx="40"
        cy="40"
        r="17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        pathLength={100}
        className="boot-draw"
      />
      {["M40 2v20", "M40 58v20", "M2 40h20", "M58 40h20"].map((d, i) => (
        <path
          key={d}
          d={d}
          stroke="currentColor"
          strokeWidth="1.5"
          pathLength={100}
          className="boot-draw"
          style={{ animationDelay: `${200 + i * 70}ms` }}
        />
      ))}
      <circle cx="40" cy="40" r="2.2" fill="currentColor" className="boot-pulse" />
    </svg>
  );
}

/** Three dots lighting up in turn. */
function Dots() {
  return (
    <span className="inline-flex gap-[3px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="boot-dot h-[3px] w-[3px] bg-current"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
  );
}
