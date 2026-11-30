"use client";

import { useEffect, useRef, useState } from "react";
import {
  type AnalysisInput,
  type AnalysisJob,
  type AnalysisKind,
  formatAreaShort,
  isActiveStatus,
  polygonArea,
  polygonCenter,
} from "@/components/map/drawing";
import type { ExportFormat } from "@/lib/exports";
import { MAX_AREA_M2 } from "@/lib/limits";
import JobRow from "./JobCard";

/** Width of the right column on desktop (panel + margins), for map padding. */
export const SIDEBAR_WIDTH = 376;
/** On phones the panel is a bottom sheet: collapsed and expanded heights. */
export const SHEET_PEEK = "max-md:h-[276px]";
const SHEET_OPEN = "max-md:h-[78dvh]";

type SidebarProps = {
  /** False while the AI worker isn't deployed: samples only, Run disabled. */
  live: boolean;
  area: AnalysisInput | null;
  /** True while the area is being drawn on the map. */
  drawing: boolean;
  jobs: AnalysisJob[];
  disabled: boolean;
  onDrawArea: () => void;
  onCancelDraw: () => void;
  onFinishDraw: () => void;
  onClearArea: () => void;
  onFocusArea: () => void;
  onStart: (kind: AnalysisKind) => void;
  onFocusJob: (id: string) => void;
  onCancelJob: (id: string) => void;
  onDownloadJob: (id: string, format: ExportFormat) => void;
  onRemoveJob: (id: string) => void;
  /** Jobs whose results are hidden on the map. */
  hiddenResults: Set<string>;
  onToggleResult: (id: string) => void;
};

const ANALYSES: { kind: AnalysisKind; title: string; hint: string }[] = [
  { kind: "detect", title: "Object detection", hint: "Boxes and labels" },
  { kind: "segment", title: "Segmentation", hint: "Exact outlines" },
];

/** "< 1km²" / "< 50,000m²" */
const limitText = (m2: number) => `< ${formatAreaShort(m2).replace(" ", "")}`;

export default function Sidebar({
  live,
  area,
  drawing,
  jobs,
  disabled,
  onDrawArea,
  onCancelDraw,
  onFinishDraw,
  onClearArea,
  onFocusArea,
  onStart,
  onFocusJob,
  onCancelJob,
  onDownloadJob,
  onRemoveJob,
  hiddenResults,
  onToggleResult,
}: SidebarProps) {
  const areaM2 = area ? polygonArea(area.geometry) : null;
  const [selected, setSelected] = useState<AnalysisKind | null>(null);

  // Phones: bottom sheet. Collapsed while drawing (to see the map), opened
  // once an area is drawn so the analyses are in view.
  const [sheetOpen, setSheetOpen] = useState(false);
  const expanded = sheetOpen && !drawing;
  const areaId = area?.featureId;
  useEffect(() => {
    if (areaId == null || drawing) return;
    const t = setTimeout(() => setSheetOpen(true), 0);
    return () => clearTimeout(t);
  }, [areaId, drawing]);

  // Only one analysis runs at a time.
  const running = jobs.find((j) => isActiveStatus(j.status));

  const canRun = (kind: AnalysisKind) =>
    !disabled && !drawing && !running && areaM2 !== null && areaM2 <= MAX_AREA_M2[kind];
  // A choice that can no longer run (area cleared / too big) counts as off.
  const chosen = selected && canRun(selected) ? selected : null;

  // Switching one on switches the other off.
  const toggle = (kind: AnalysisKind) => setSelected((prev) => (prev === kind ? null : kind));

  const run = () => {
    if (!chosen) return;
    onStart(chosen);
    setSelected(null);
  };

  // Bring a newly started job into view (the list sits below the fold).
  const jobsRef = useRef<HTMLElement>(null);
  const newest = jobs[0]?.createdAt;
  useEffect(() => {
    // Not for the samples loaded on start: keep the panel at the top.
    if (newest && !jobs[0]?.sample) {
      jobsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newest]);

  const totalObjects = jobs.reduce(
    (sum, job) => sum + Object.values(job.stats ?? {}).reduce((a, n) => a + n, 0),
    0,
  );

  return (
    <aside
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col max-md:transition-[height] max-md:duration-300 md:inset-x-auto md:inset-y-0 md:right-0 md:w-[376px] ${
        expanded ? SHEET_OPEN : SHEET_PEEK
      }`}
    >
      <div className="ui-panel pointer-events-auto flex min-h-0 flex-1 flex-col max-md:border-x-0 max-md:border-b-0 md:mx-3 md:mt-3">
        {/* Phones: grab handle to expand / collapse the sheet. */}
        <button
          type="button"
          onClick={() => setSheetOpen((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse panel" : "Expand panel"}
          className="flex w-full items-center justify-center pb-1 pt-2.5 md:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </button>

        <div className="ui-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-5 pt-5 md:pt-6">
          {/* Area of interest */}
          <section>
            <SectionHead title="Area of interest" />
            <div className="mt-3.5">
              {drawing ? (
                <DrawingState onCancel={onCancelDraw} onFinish={onFinishDraw} />
              ) : area && areaM2 !== null ? (
                <AreaState
                  area={area}
                  areaM2={areaM2}
                  onFocus={onFocusArea}
                  onRedraw={onDrawArea}
                  onClear={onClearArea}
                />
              ) : (
                <EmptyState disabled={disabled} onDraw={onDrawArea} />
              )}
            </div>
          </section>

          {/* Analysis */}
          <section className="pt-7">
            <SectionHead title="Analysis" />

            <div
              className="mt-3.5 flex flex-col gap-2"
              role="radiogroup"
              aria-label="Analysis type"
            >
              {ANALYSES.map((a) => {
                const limit = MAX_AREA_M2[a.kind];
                const over = areaM2 !== null && areaM2 > limit;
                const isRunning = running?.kind === a.kind;
                const on = chosen === a.kind || isRunning;
                return (
                  <button
                    key={a.kind}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-on={on}
                    data-running={isRunning}
                    disabled={!canRun(a.kind)}
                    onClick={() => {
                      if (!isRunning) toggle(a.kind);
                    }}
                    className="ui-tile"
                  >
                    <span className="ui-radio" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-slate-100">
                        {a.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-[var(--ui-muted)]">
                        {a.hint}
                      </span>
                    </span>
                    <span className="ui-chip shrink-0" data-warn={over}>
                      {limitText(limit)}
                    </span>
                  </button>
                );
              })}
            </div>

            {running ? (
              <div className="ui-enter mt-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12px] text-slate-300">
                    {ANALYSES.find((a) => a.kind === running.kind)?.title ?? running.kind}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-[var(--ui-amber)]">
                    {running.status === "running"
                      ? `${Math.round(running.progress * 100)}%`
                      : "Queued"}
                  </span>
                </div>
                <div className="ui-track mt-2">
                  <div
                    className={`h-full ${
                      running.status === "running"
                        ? "ui-progress-run bg-[var(--ui-amber)]"
                        : "ui-progress-run w-full bg-white/20"
                    }`}
                    style={
                      running.status === "running"
                        ? { width: `${Math.max(Math.round(running.progress * 100), 2)}%` }
                        : undefined
                    }
                  />
                </div>
                {running.message && (
                  <p className="mt-2 truncate text-[11px] text-[var(--ui-muted)]">
                    {running.message}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onCancelJob(running.id)}
                  className="ui-btn ui-btn-danger mt-3 w-full py-2 text-[12px]"
                >
                  Cancel analysis
                </button>
              </div>
            ) : chosen ? (
              live ? (
                <button
                  type="button"
                  onClick={run}
                  className="ui-btn ui-btn-primary ui-enter mt-3.5 w-full py-2.5 text-[12.5px]"
                >
                  Run analysis
                </button>
              ) : (
                // Disabled until the AI worker is deployed. The wrapper takes
                // the hover, since disabled buttons don't get mouse events.
                <div
                  className="group relative mt-3.5"
                  title="Live analysis will be available soon."
                >
                  <button
                    type="button"
                    disabled
                    aria-describedby="run-soon"
                    className="ui-btn pointer-events-none w-full py-2.5 text-[12.5px]"
                  >
                    Run analysis
                  </button>
                  <span
                    id="run-soon"
                    role="tooltip"
                    className="ui-tip ui-tip-hover absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap px-2 py-1"
                  >
                    Live analysis will be available soon.
                  </span>
                  {/* Touch screens have no hover: say it in plain text. */}
                  <p className="mt-2 text-center text-[11px] text-[var(--ui-amber)] md:hidden">
                    Live analysis will be available soon.
                  </p>
                </div>
              )
            ) : (
              <p className="mt-2.5 text-[11px] text-[var(--ui-muted)]">
                {areaM2 === null
                  ? "Draw an area to enable analyses."
                  : "Select an analysis to run."}
              </p>
            )}
          </section>

          {/* Results */}
          <section ref={jobsRef} className="scroll-mt-3 pt-7">
            <SectionHead title="Results" />
            <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ui-muted)]">
              {live
                ? jobs.length
                  ? `${jobs.length} run${jobs.length === 1 ? "" : "s"} · ${totalObjects} object${
                      totalObjects === 1 ? "" : "s"
                    }`
                  : "No runs yet."
                : "Sample results · live analysis off."}
            </p>

            {jobs.length === 0 ? (
              <EmptyResults disabled={disabled} onDraw={onDrawArea} />
            ) : (
              <ul className="mt-3 flex flex-col gap-2.5">
                {jobs.map((job) => (
                  <JobRow
                    key={job.id}
                    job={job}
                    onFocus={() => onFocusJob(job.id)}
                    onDownload={(f) => onDownloadJob(job.id, f)}
                    onRemove={() => onRemoveJob(job.id)}
                    visible={!hiddenResults.has(job.id)}
                    onToggleVisible={() => onToggleResult(job.id)}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="pointer-events-auto mt-2 flex items-center justify-between bg-[var(--ui-panel-solid)] px-5 py-3 text-[10px] text-[var(--ui-dim)] max-md:hidden">
          <span>MapTiler / OSM</span>
          <span>Satellite v2</span>
        </footer>
      </div>
    </aside>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────

function SectionHead({ title }: { title: string }) {
  return (
    <h2 className="border-b border-[var(--ui-line)] pb-2 text-[13px] font-medium tracking-[-0.01em] text-slate-200">
      {title}
    </h2>
  );
}

function Crosshair({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`shrink-0 ${className}`} aria-hidden>
      <circle
        cx="20"
        cy="20"
        r="11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="2 2.5"
      />
      <path d="M20 3v8M20 29v8M3 20h8M29 20h8" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="1.4" fill="currentColor" />
    </svg>
  );
}

function EmptyState({ disabled, onDraw }: { disabled: boolean; onDraw: () => void }) {
  return (
    <>
      <div className="flex items-start gap-3">
        <Crosshair className="mt-0.5 h-8 w-8 text-[var(--ui-dim)]" />
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium text-slate-200">No area selected</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ui-muted)]">
            Outline a region on the map to begin.
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onDraw}
        className="ui-btn mt-3.5 w-full py-2 text-[12px]"
      >
        Draw area
      </button>
    </>
  );
}

function DrawingState({ onCancel, onFinish }: { onCancel: () => void; onFinish: () => void }) {
  return (
    <>
      <div className="flex items-start gap-3">
        <Crosshair className="mt-0.5 h-8 w-8 text-[var(--ui-amber)]" />
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium text-[var(--ui-amber)]">Drawing area</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ui-muted)]">
            <span className="md:hidden">Tap to add points (3 or more), then Finish.</span>
            <span className="max-md:hidden">
              Click to add points · right-click to finish.
            </span>
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onFinish}
          className="ui-btn ui-btn-primary py-2 text-[12px]"
        >
          Finish
        </button>
        <button type="button" onClick={onCancel} className="ui-btn py-2 text-[12px]">
          Cancel
        </button>
      </div>
    </>
  );
}

function AreaState({
  area,
  areaM2,
  onFocus,
  onRedraw,
  onClear,
}: {
  area: AnalysisInput;
  areaM2: number;
  onFocus: () => void;
  onRedraw: () => void;
  onClear: () => void;
}) {
  const [lng, lat] = polygonCenter(area.geometry);
  const vertices = area.geometry.coordinates[0].length - 1;

  return (
    <div className="ui-enter">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[26px] font-medium leading-none tracking-[-0.02em] tabular-nums text-slate-50">
            {formatAreaShort(areaM2)}
          </p>
          <p className="mt-1 truncate text-[11px] tabular-nums text-[var(--ui-muted)]">
            {vertices} points <span className="text-[var(--ui-dim)]">·</span>{" "}
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </p>
        </div>
        <Crosshair className="mb-0.5 h-7 w-7 text-[var(--ui-amber)]" />
      </div>
      <div className="mt-3.5 grid grid-cols-3 gap-2">
        <button type="button" onClick={onFocus} className="ui-btn py-2 text-[11.5px]">
          Locate
        </button>
        <button type="button" onClick={onRedraw} className="ui-btn py-2 text-[11.5px]">
          Redraw
        </button>
        <button type="button" onClick={onClear} className="ui-btn py-2 text-[11.5px]">
          Clear
        </button>
      </div>
    </div>
  );
}

function EmptyResults({ disabled, onDraw }: { disabled: boolean; onDraw: () => void }) {
  return (
    <div className="mt-3 rounded-[3px] border border-dashed border-[var(--ui-line-strong)] px-4 py-4">
      <div className="flex items-start gap-3">
        <svg
          viewBox="0 0 32 32"
          className="mt-0.5 h-7 w-7 shrink-0 text-[var(--ui-dim)]"
          aria-hidden
        >
          <path
            d="M4 9V4h5M23 4h5v5M28 23v5h-5M9 28H4v-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M16 9v14M9 16h14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-slate-200">No results yet</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--ui-muted)]">
            Run an analysis on a drawn area. Results show up here with their objects,
            exports and map layer.
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onDraw}
        className="ui-btn mt-3 w-full py-2 text-[11.5px]"
      >
        Draw an area
      </button>
    </div>
  );
}
