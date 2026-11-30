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
export const SHEET_PEEK = "max-md:h-[258px]";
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

const ANALYSES: { kind: AnalysisKind; title: string }[] = [
  { kind: "detect", title: "Object detection" },
  { kind: "segment", title: "Segmentation" },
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

  return (
    <aside
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col font-mono max-md:transition-[height] max-md:duration-300 md:inset-x-auto md:inset-y-0 md:right-0 md:w-[376px] ${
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
        <header className="px-5 pb-3 pt-2 md:pb-4 md:pt-5">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-[22px] font-light leading-none tracking-[0.02em] text-slate-50 md:text-[30px] tracking-wide">
              GEOSENTINEL
            </h1>
            <span className="whitespace-nowrap pt-0.5 text-[10px] text-[var(--ui-muted)]">
              STATUS <span className="ui-sep">{"//"}</span>{" "}
              {disabled ? (
                <span className="text-[var(--ui-amber)]">LOADING</span>
              ) : (
                <span className="text-[var(--ui-green)]">READY</span>
              )}
            </span>
          </div>
          <p className="mt-3 whitespace-nowrap text-[10px] uppercase tracking-[0.02em] text-[var(--ui-muted)] max-md:hidden">
            Find and outline objects in satellite imagery
          </p>
        </header>

        <div className="ui-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-4">
          {/* Area of interest */}
          <section className="ui-corners px-4 pb-4 pt-5">
            <Heading>Area of interest</Heading>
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
          </section>

          {/* Analysis */}
          <section className="ui-corners px-4 pb-4 pt-5">
            <Heading>Analysis</Heading>
            <div className="mt-4 grid grid-cols-2">
              {ANALYSES.map((a, i) => {
                const limit = MAX_AREA_M2[a.kind];
                const over = areaM2 !== null && areaM2 > limit;
                return (
                  <div
                    key={a.kind}
                    className={`flex flex-col gap-3 ${
                      i === 0 ? "pr-3" : "border-l border-[var(--ui-line-strong)] pl-3"
                    }`}
                  >
                    <p className="whitespace-nowrap text-[13px] uppercase leading-tight text-slate-100">
                      {a.title}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <Toggle
                        label={a.title}
                        on={chosen === a.kind || running?.kind === a.kind}
                        disabled={!canRun(a.kind)}
                        onChange={() => toggle(a.kind)}
                      />
                      <span className="ui-chip" data-warn={over}>
                        {limitText(limit)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            {running ? (
              <div className="ui-enter mt-4 flex flex-col gap-2">
                <p className="text-[12px] uppercase text-[var(--ui-amber)]">
                  Analysis in progress
                  {running.status === "running" && ` ${Math.round(running.progress * 100)}%`}
                  <span className="text-[var(--ui-muted)] normal-case">
                    {" "}
                    · one at a time
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => onCancelJob(running.id)}
                  className="ui-btn w-full py-2 text-[15px] hover:!border-rose-400 hover:!bg-rose-400/10 hover:!text-rose-300"
                >
                  Cancel analysis
                </button>
              </div>
            ) : (
              chosen &&
              (live ? (
                <button
                  type="button"
                  onClick={run}
                  className="ui-btn ui-enter mt-4 w-full py-2 text-[15px]"
                >
                  Run analysis
                </button>
              ) : (
                // Disabled until the AI worker is deployed. The wrapper takes
                // the hover, since disabled buttons don't get mouse events.
                <div className="group ui-enter relative mt-4" title="Live analysis will be available soon">
                  <button
                    type="button"
                    disabled
                    aria-describedby="run-soon"
                    className="ui-btn pointer-events-none w-full py-2 text-[15px]"
                  >
                    Run analysis
                  </button>
                  <span
                    id="run-soon"
                    role="tooltip"
                    className="ui-tip ui-tip-hover absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap px-2 py-[3px]"
                  >
                    Live analysis will be available soon
                  </span>
                  {/* Touch screens have no hover: say it in plain text. */}
                  <p className="mt-2 text-center text-[11px] uppercase text-[var(--ui-amber)] md:hidden">
                    Live analysis will be available soon
                  </p>
                </div>
              ))
            )}
          </section>

          {/* Results */}
          <section ref={jobsRef} className="scroll-mt-3 px-4 pt-3">
            <Heading>Results</Heading>
            <p className="mt-2 text-[12px] uppercase tracking-[0.04em] text-[var(--ui-muted)]">
              {live ? "Each analysis you run appears here." : "Sample results \u00b7 live analysis coming soon."}
            </p>
            <div className="mt-4 border border-dashed border-[var(--ui-line-strong)] px-4 py-3.5">
              {jobs.length === 0 ? (
                <ul className="flex flex-col gap-2.5 text-[15px] uppercase text-slate-100">
                  <li>
                    <span className="text-[var(--ui-muted)]">01</span>{" "}
                    <span className="ui-sep">{"//"}</span> Draw an area
                  </li>
                  <li>
                    <span className="text-[var(--ui-muted)]">02</span>{" "}
                    <span className="ui-sep">{"//"}</span> Choose an analysis
                  </li>
                </ul>
              ) : (
                <ul className="flex flex-col divide-y divide-dashed divide-[var(--ui-line)]">
                  {jobs.map((job, i) => (
                    <JobRow
                      key={job.id}
                      job={job}
                      number={jobs.length - i}
                      onFocus={() => onFocusJob(job.id)}
                      onDownload={(f) => onDownloadJob(job.id, f)}
                      onRemove={() => onRemoveJob(job.id)}
                      visible={!hiddenResults.has(job.id)}
                      onToggleVisible={() => onToggleResult(job.id)}
                    />
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      <footer className="pointer-events-auto mt-2 flex items-center justify-between bg-[var(--ui-panel-solid)] px-5 py-2 text-[13px] text-slate-200 max-md:hidden">
        <span>
          STATUS <span className="ui-sep">{"//"}</span> {disabled ? "LOADING" : "READY"}
        </span>
        <span className="text-[var(--ui-muted)]">© MapTiler © OSM</span>
      </footer>
    </aside>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[16px] uppercase tracking-[0.02em] text-slate-100">{children}</h2>;
}

function Crosshair({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`h-10 w-10 shrink-0 ${className}`} aria-hidden>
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
      <div className="mt-4 flex items-center gap-4 pl-1">
        <Crosshair className="text-[var(--ui-muted)]" />
        <div>
          <p className="text-[18px] font-light uppercase text-slate-300">
            No area selected <span className="text-[var(--ui-muted)]">{"//"}</span>
          </p>
          <p className="text-[12px] text-[var(--ui-muted)]">Outline area to begin analysis</p>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onDraw}
        className="ui-btn mt-5 w-full py-2 text-[15px]"
      >
        Draw area
      </button>
    </>
  );
}

function DrawingState({ onCancel, onFinish }: { onCancel: () => void; onFinish: () => void }) {
  return (
    <>
      <div className="mt-4 flex items-center gap-4 pl-1">
        <Crosshair className="text-[var(--ui-amber)]" />
        <div>
          <p className="text-[18px] font-light uppercase text-[var(--ui-amber)]">
            Drawing area <span className="opacity-60">{"//"}</span>
          </p>
          <p className="text-[12px] text-[var(--ui-muted)]">
            <span className="md:hidden">Tap to add points (3 or more), then Finish</span>
            <span className="max-md:hidden">Click to add points · right-click to finish</span>
          </p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-1.5">
        <button type="button" onClick={onFinish} className="ui-btn py-2 text-[15px]">
          Finish
        </button>
        <button type="button" onClick={onCancel} className="ui-btn py-2 text-[15px]">
          Cancel <span className="text-[var(--ui-muted)] max-md:hidden">(Esc)</span>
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
      <div className="mt-4 flex items-center gap-4 pl-1">
        <Crosshair className="text-[var(--ui-amber)]" />
        <div className="min-w-0">
          <p className="text-[22px] font-light leading-tight text-slate-50">
            {formatAreaShort(areaM2)}
          </p>
          <p className="truncate text-[12px] text-[var(--ui-muted)]">
            {vertices} pts <span className="ui-sep">{"//"}</span> {lat.toFixed(5)}, {lng.toFixed(5)}
          </p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-1.5 text-[13px]">
        <button type="button" onClick={onFocus} className="ui-btn py-1.5">
          Locate
        </button>
        <button type="button" onClick={onRedraw} className="ui-btn py-1.5">
          Redraw
        </button>
        <button type="button" onClick={onClear} className="ui-btn py-1.5">
          Clear
        </button>
      </div>
    </div>
  );
}

function Toggle({
  label,
  on,
  disabled,
  onChange,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="ui-toggle"
    >
      <span>
        {disabled && (
          <svg viewBox="0 0 24 24" className="h-3 w-3" aria-hidden>
            <path
              d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4 4l16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
    </button>
  );
}
