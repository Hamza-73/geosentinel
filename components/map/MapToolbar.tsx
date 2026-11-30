"use client";

import { useEffect, useState } from "react";
import type { Map } from "maplibre-gl";
import type { TerraDraw } from "terra-draw";
import { MIN_POINTS, placedVertices } from "./drawing";

type MapToolbarProps = {
  map: Map;
  draw: TerraDraw;
  /** True while the area of interest is being drawn. */
  drawing: boolean;
  hasArea: boolean;
  onDraw: () => void;
  onCancelDraw: () => void;
  onClearArea: () => void;
};

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Floating tool bar on the left edge of the map. */
export default function MapToolbar({
  map,
  draw,
  drawing,
  hasArea,
  onDraw,
  onCancelDraw,
  onClearArea,
}: MapToolbarProps) {
  const [bearing, setBearing] = useState(() => map.getBearing());
  const [placed, setPlaced] = useState(0);

  useEffect(() => {
    const onRotate = () => setBearing(map.getBearing());
    map.on("rotate", onRotate);
    return () => {
      map.off("rotate", onRotate);
    };
  }, [map]);

  useEffect(() => {
    if (!drawing) return;
    const update = () => setPlaced(placedVertices(draw));
    draw.on("change", update);
    return () => draw.off("change", update);
  }, [draw, drawing]);

  const ready = placed >= MIN_POINTS.area;

  return (
    <div className="ui-panel absolute left-3 top-[76px] z-10 flex flex-col py-1 md:left-5 md:top-[30%]">
      <Tool
        label={drawing ? "Cancel drawing" : hasArea ? "Redraw area" : "Draw area"}
        active={drawing}
        onClick={drawing ? onCancelDraw : onDraw}
        tip={
          drawing
            ? `${placed} pt${placed === 1 ? "" : "s"} // ${
                ready ? "right-click to finish" : `min ${MIN_POINTS.area} points`
              }`
            : undefined
        }
      >
        <circle cx="12" cy="12" r="6.5" {...stroke} />
        <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" {...stroke} />
      </Tool>
      <Divider />
      <Tool label="Zoom in" onClick={() => map.zoomIn()}>
        <path d="M12 5v14M5 12h14" {...stroke} />
      </Tool>
      <Tool label="Zoom out" onClick={() => map.zoomOut()}>
        <path d="M5 12h14" {...stroke} />
      </Tool>
      <Divider />
      <Tool
        label="North up"
        onClick={() => map.easeTo({ bearing: 0, pitch: 0, duration: 600 })}
      >
        <g
          style={{ transform: `rotate(${-bearing}deg)`, transformOrigin: "12px 12px" }}
          className="transition-transform duration-300"
        >
          <circle cx="12" cy="12" r="9" {...stroke} />
          <path d="M12 5l2.6 7h-5.2z" fill="currentColor" />
          <path d="M12 19l-2.6-7h5.2z" {...stroke} />
        </g>
      </Tool>
      <Divider />
      <Tool label="Clear area" disabled={!hasArea || drawing} onClick={onClearArea}>
        <path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" {...stroke} />
        <path d="M10 11l4 5M14 11l-4 5" {...stroke} />
      </Tool>
    </div>
  );
}

function Divider() {
  return <span className="mx-2.5 my-1 h-px bg-[var(--ui-line)]" aria-hidden />;
}

function Tool({
  label,
  onClick,
  active = false,
  disabled = false,
  tip,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  /** Persistent tooltip text (shown without hover). */
  tip?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group relative">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={`relative grid h-11 w-11 place-items-center transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
          active
            ? "bg-[rgb(var(--ui-amber-rgb)/0.09)] text-[var(--ui-amber)]"
            : "text-slate-200 hover:text-[var(--ui-amber)]"
        }`}
      >
        {active && (
          <span
            className="absolute bottom-2 left-0 top-2 w-[2px] bg-[var(--ui-amber)]"
            aria-hidden
          />
        )}
        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden>
          {children}
        </svg>
      </button>
      <span
        data-show={Boolean(tip)}
        // Touch screens: no hover, and the panel already explains drawing.
        className="ui-tip ui-tip-hover absolute left-full top-1/2 ml-2.5 -mt-[13px] whitespace-nowrap px-2 py-[3px] max-md:hidden"
      >
        {tip ?? label}
      </span>
    </div>
  );
}
