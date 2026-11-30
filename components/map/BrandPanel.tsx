/** Floating brand plate, top-left over the map. Matches the sidebar panel. */
export default function BrandPanel() {
  return (
    <div className="ui-panel pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2.5 px-3.5 py-2.5 md:left-5 md:top-4">
      {/* <svg
        viewBox="0 0 32 32"
        className="h-6 w-6 shrink-0 text-[var(--ui-amber)]"
        aria-hidden
      >
        <circle
          cx="16"
          cy="16"
          r="8.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeDasharray="2 2.5"
        />
        <path
          d="M16 2v6M16 24v6M2 16h6M24 16h6"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <circle cx="16" cy="16" r="1.5" fill="currentColor" />
      </svg> */}
        <h1 className="text-[20px] font-medium leading-none tracking-[0.12em] text-slate-50 md:text-[20px]">
          GEOSENTINEL
        </h1>
        {/* <p className="mt-1 text-[9px] tracking-[0.01em] text-[var(--ui-muted)]">
          Satellite analysis console
        </p> */}
    </div>
  );
}
