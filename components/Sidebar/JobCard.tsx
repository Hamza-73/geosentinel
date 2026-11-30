"use client";

import {
  type AnalysisJob,
  formatAreaShort,
  isActiveStatus,
  type JobStatus,
  polygonArea,
} from "@/components/map/drawing";
import { prettyLabel, RESULT_COLORS } from "@/components/map/resultLayers";
import type { ExportFormat } from "@/lib/exports";

const KIND_LABEL = { detect: "Object detection", segment: "Segmentation" } as const;

const STATUS: Record<JobStatus, { label: string; tone: string }> = {
  starting: { label: "Starting", tone: "text-[var(--ui-muted)]" },
  queued: { label: "Queued", tone: "text-[var(--ui-muted)]" },
  running: { label: "Running", tone: "text-[var(--ui-amber)]" },
  done: { label: "Done", tone: "text-[var(--ui-green)]" },
  error: { label: "Failed", tone: "text-[var(--ui-rose)]" },
  cancelled: { label: "Cancelled", tone: "text-[var(--ui-dim)]" },
};

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: "geojson", label: "GeoJSON" },
  { value: "csv", label: "CSV" },
  { value: "png", label: "PNG" },
];

type JobRowProps = {
  job: AnalysisJob;
  onFocus: () => void;
  onDownload: (format: ExportFormat) => void;
  onRemove: () => void;
  /** Whether the result is shown on the map. */
  visible: boolean;
  onToggleVisible: () => void;
};

/**
 * One analysis run as a short report: status, count, where it ran,
 * what it found, and the few actions that matter.
 */
export default function JobRow({
  job,
  onFocus,
  onDownload,
  onRemove,
  visible,
  onToggleVisible,
}: JobRowProps) {
  const status = STATUS[job.status];
  const active = isActiveStatus(job.status);
  const pct = Math.round(job.progress * 100);
  const color = RESULT_COLORS[job.kind];

  const stats = Object.entries(job.stats ?? {}).sort((a, b) => b[1] - a[1]);
  const total = stats.length
    ? stats.reduce((sum, [, n]) => sum + n, 0)
    : (job.result?.features.length ?? 0);

  const area =
    job.geometry.type === "Polygon" ? formatAreaShort(polygonArea(job.geometry)) : "";
  const time = new Date(job.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  // Keep the card quiet: two labels and a count of the rest.
  const labels = job.kind === "detect" ? stats.slice(0, 2) : [];
  const moreLabels = job.kind === "detect" ? Math.max(stats.length - 2, 0) : 0;

  const labelTitle = stats.map(([label, n]) => `${prettyLabel(label)} ${n}`).join(", ");

  return (
    <li className="ui-enter">
      <article className="ui-card px-3.5 py-3">
        <header className="flex items-center gap-2">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: color, opacity: visible ? 1 : 0.3 }}
            aria-hidden
          />
          <h3 className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-100">
            {KIND_LABEL[job.kind]}
          </h3>
          <span className={`shrink-0 text-[11px] ${status.tone}`}>{status.label}</span>
        </header>

        {job.status === "done" && (
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[28px] font-medium leading-none tracking-[-0.02em] tabular-nums text-slate-50">
              {total}
            </span>
            <span className="text-[11px] text-[var(--ui-muted)]">
              {total === 1 ? "object" : "objects"}
            </span>
          </div>
        )}

        {job.status === "running" && (
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-[28px] font-medium leading-none tracking-[-0.02em] tabular-nums text-slate-50">
              {pct}%
            </span>
            <span className="text-[11px] text-[var(--ui-muted)]">complete</span>
          </div>
        )}

        {(job.status === "starting" || job.status === "queued") && (
          <p className="mt-1.5 text-[12px] text-[var(--ui-muted)]">
            {job.status === "starting" ? "Preparing analysis…" : "Waiting for a worker…"}
          </p>
        )}

        {job.status === "cancelled" && (
          <p className="mt-1.5 text-[12px] text-[var(--ui-dim)]">Run cancelled.</p>
        )}

        {job.status === "error" && (
          <p
            className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--ui-rose)]"
            title={job.error ?? "The analysis failed."}
          >
            {job.error ?? "The analysis failed."}
          </p>
        )}

        <p className="mt-1 text-[11px] tabular-nums text-[var(--ui-muted)]">
          {area && (
            <>
              {area} <span className="text-[var(--ui-dim)]">·</span>{" "}
            </>
          )}
          {time}
        </p>

        {job.status === "done" && labels.length > 0 && (
          <p
            className="mt-2 text-[11.5px] leading-relaxed text-slate-300"
            title={labelTitle}
          >
            {labels.map(([label, n], i) => (
              <span key={label}>
                {i > 0 && <span className="text-[var(--ui-dim)]"> · </span>}
                {prettyLabel(label)}{" "}
                <span className="tabular-nums text-[var(--ui-muted)]">{n}</span>
              </span>
            ))}
            {moreLabels > 0 && (
              <span className="text-[var(--ui-dim)]">
                {" · "}+{moreLabels} {moreLabels === 1 ? "class" : "classes"}
              </span>
            )}
          </p>
        )}

        {job.status === "running" && (
          <div className="mt-2.5">
            <div className="ui-track">
              <div
                className="ui-progress-run h-full bg-[var(--ui-amber)]"
                style={{ width: `${Math.max(pct, 2)}%` }}
              />
            </div>
            {job.message && (
              <p className="mt-2 truncate text-[11px] text-[var(--ui-muted)]">
                {job.message}
              </p>
            )}
          </div>
        )}

        <footer className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--ui-line)] pt-2.5">
          <div className="flex items-center gap-3">
            {job.status === "done" && job.result && (
              <button
                type="button"
                onClick={onToggleVisible}
                aria-pressed={visible}
                className="flex items-center gap-1.5 text-[11px] text-[var(--ui-muted)] transition-colors hover:text-[var(--ui-amber)]"
              >
                <EyeIcon off={!visible} />
                {visible ? "Shown" : "Hidden"}
              </button>
            )}

            <button
              type="button"
              onClick={onFocus}
              className="flex items-center gap-1.5 text-[11px] text-[var(--ui-muted)] transition-colors hover:text-[var(--ui-amber)]"
            >
              <LocateIcon />
              Locate
            </button>
          </div>

          <div className="flex items-center gap-1">
            {job.status === "done" && job.result && (
              <label className="relative flex h-7 cursor-pointer items-center gap-1 rounded-[3px] border border-[var(--ui-line)] px-2 text-[11px] text-[var(--ui-muted)] transition-colors hover:border-[var(--ui-amber)] hover:text-[var(--ui-amber)] focus-within:border-[var(--ui-amber)] focus-within:text-[var(--ui-amber)]">
                <DownloadIcon />
                Export
                <ChevronDownIcon />
                <select
                  aria-label="Export result"
                  defaultValue=""
                  onChange={(e) => {
                    const value = e.currentTarget.value as ExportFormat | "";
                    if (value) onDownload(value);
                    e.currentTarget.value = "";
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                >
                  <option value="" disabled>
                    Export
                  </option>
                  {FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!active && (
              <button
                type="button"
                onClick={onRemove}
                className="ui-icon-btn ui-icon-danger"
                aria-label="Remove result"
                title="Remove result"
              >
                <TrashIcon />
              </button>
            )}
          </div>
        </footer>
      </article>
    </li>
  );
}

// ── Icons ───────────────────────────────────────────────────────────────

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg {...iconProps} className="h-3.5 w-3.5">
      <path d="M2.75 12S6.2 6.25 12 6.25 21.25 12 21.25 12 17.8 17.75 12 17.75 2.75 12 2.75 12Z" />
      <circle cx="12" cy="12" r="2.6" />
      {off && <path d="m4 4 16 16" />}
    </svg>
  );
}

function LocateIcon() {
  return (
    <svg {...iconProps} className="h-3.5 w-3.5">
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg {...iconProps} className="h-3.5 w-3.5">
      <path d="M12 3.5v10m0 0 3.5-3.5M12 13.5 8.5 10M4.5 19.5h15" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg {...iconProps} className="h-3 w-3">
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg {...iconProps} className="h-3.5 w-3.5">
      <path d="M4.5 7h15M10 7V5h4v2M6.5 7l1 13h9l1-13" />
    </svg>
  );
}
