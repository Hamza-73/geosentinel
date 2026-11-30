"use client";

import {
  type AnalysisJob,
  formatAreaShort,
  isActiveStatus,
  type JobStatus,
  polygonArea,
} from "@/components/map/drawing";
import { RESULT_COLORS } from "@/components/map/resultLayers";
import type { ExportFormat } from "@/lib/exports";

const KIND_LABEL = { detect: "Object detection", segment: "Segmentation" } as const;

const STATUS: Record<JobStatus, { label: string; className: string }> = {
  starting: { label: "Starting", className: "text-[var(--ui-muted)]" },
  queued: { label: "Waiting", className: "text-[var(--ui-muted)]" },
  running: { label: "Working", className: "text-[var(--ui-amber)]" },
  done: { label: "Done", className: "text-[var(--ui-green)]" },
  error: { label: "Failed", className: "text-rose-400" },
  cancelled: { label: "Cancelled", className: "text-[var(--ui-dim)]" },
};

type JobRowProps = {
  job: AnalysisJob;
  /** Run number shown as "01 //". */
  number: number;
  onFocus: () => void;
  onDownload: (format: ExportFormat) => void;
  onRemove: () => void;
  /** Whether the result is shown on the map. */
  visible: boolean;
  onToggleVisible: () => void;
};

/** One analysis as a log line: "01 // OBJECT DETECTION   WORKING 42%". */
export default function JobRow({
  job,
  number,
  onFocus,
  onDownload,
  onRemove,
  visible,
  onToggleVisible,
}: JobRowProps) {
  const status = STATUS[job.status];
  const active = isActiveStatus(job.status);
  const pct = Math.round(job.progress * 100);
  const total = job.stats ? Object.values(job.stats).reduce((a, b) => a + b, 0) : 0;
  const area =
    job.geometry.type === "Polygon" ? formatAreaShort(polygonArea(job.geometry)) : "";
  const time = new Date(job.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return (
    <li className="ui-enter flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0">
      {/* Log line */}
      <div className="flex min-w-0 items-baseline gap-2 whitespace-nowrap text-[14px]">
        <span className="shrink-0 text-[var(--ui-muted)]">{String(number).padStart(2, "0")}</span>
        <span className="ui-sep shrink-0">{"//"}</span>
        <span className="min-w-0 truncate uppercase text-slate-100">{KIND_LABEL[job.kind]}</span>
        <span
          className="mb-[2px] h-1.5 w-1.5 shrink-0 self-center"
          style={{ background: RESULT_COLORS[job.kind] }}
        />
        <span className={`ml-auto shrink-0 text-xs uppercase ${status.className}`}>
          {status.label}
        </span>
      </div>

      <div className="flex flex-col gap-2 pl-[42px]">
        <p className="text-[11px] text-[var(--ui-dim)]">
          {area} <span className="ui-sep">{"//"}</span> {time}
        </p>

        {/* Progress line */}
        {active && (
          <div className="flex items-center gap-2.5">
            <div className="h-[2px] min-w-0 flex-1 bg-white/10">
              <div
                className={`h-full transition-[width] duration-700 ${
                  job.status === "running"
                    ? "ui-progress-run bg-[var(--ui-amber)]"
                    : "ui-progress-run w-full bg-white/15"
                }`}
                style={job.status === "running" ? { width: `${Math.max(pct, 2)}%` } : undefined}
              />
            </div>
            {job.status === "running" && (
              <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-[var(--ui-amber)]">
                {pct}%
              </span>
            )}
          </div>
        )}

        {/* Results */}
        {job.status === "done" && job.stats && (
          <p className="text-xs uppercase leading-relaxed text-slate-300">
            <span className="text-slate-50">
              {total} object{total === 1 ? "" : "s"}
            </span>
            {Object.entries(job.stats).map(([label, n]) => (
              <span key={label}>
                {" "}
                <span className="ui-sep">·</span> {label} {n}
              </span>
            ))}
          </p>
        )}

        {/* Show / hide on the map */}
        {job.status === "done" && job.result && (
          <label className="flex w-fit cursor-pointer items-center gap-2.5 text-[11px] uppercase text-slate-300">
            <button
              type="button"
              role="switch"
              aria-checked={visible}
              onClick={onToggleVisible}
              className="ui-toggle origin-left scale-[0.8]"
            >
              <span />
            </button>
            <span className="-ml-2">{visible ? "Shown on map" : "Hidden"}</span>
          </label>
        )}

        {job.status === "error" && job.error && (
          <p className="text-xs text-rose-300">{job.error}</p>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {job.status === "done" &&
            job.result &&
            (["geojson", "csv", "png"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onDownload(f)}
                className="ui-btn px-2 py-0.5"
                title={`Download ${f.toUpperCase()}`}
              >
                {f}
              </button>
            ))}
          {/* Cancelling is done from the Analysis section's button. */}
          <span className="ml-auto flex gap-3 uppercase">
            <button
              type="button"
              onClick={onFocus}
              className="text-[var(--ui-muted)] transition-colors hover:text-[var(--ui-amber)]"
            >
              Locate
            </button>
            {!active && (
              <button
                type="button"
                onClick={onRemove}
                className="text-[var(--ui-muted)] transition-colors hover:text-rose-400"
              >
                Remove
              </button>
            )}
          </span>
        </div>
      </div>
    </li>
  );
}
