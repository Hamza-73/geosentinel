"use client";

import { useEffect, useState } from "react";
import type { Map, MapMouseEvent } from "maplibre-gl";
import type { TerraDraw } from "terra-draw";
import {
  type DrawTool,
  AREA_MODE,
  isMultiVertexTool,
  MIN_POINTS,
  placedVertices,
} from "./drawing";

type DrawHintProps = {
  map: Map;
  draw: TerraDraw;
  tool: DrawTool;
};

const hints: Record<Exclude<DrawTool, "select">, { title: string; body: string }> = {
  point: {
    title: "Draw point",
    body: "Click on the map to draw a point at this location.",
  },
  linestring: {
    title: "Draw line",
    body: `Draw at least ${MIN_POINTS.linestring} points to add a line.`,
  },
  polygon: {
    title: "Draw polygon",
    body: `Draw at least ${MIN_POINTS.polygon} points to add a polygon.`,
  },
  area: {
    title: "Area of interest",
    body: `Draw the area to analyse, at least ${MIN_POINTS.area} points.`,
  },
};

/** Floating panel (top-right of the map) shown while a drawing tool is active. */
export default function DrawHint({ map, draw, tool }: DrawHintProps) {
  const [cursor, setCursor] = useState<{ lng: number; lat: number } | null>(
    null,
  );
  const [placed, setPlaced] = useState(0);

  useEffect(() => {
    const onMove = (e: MapMouseEvent) => setCursor(e.lngLat);
    const onOut = () => setCursor(null);
    map.on("mousemove", onMove);
    map.on("mouseout", onOut);
    return () => {
      map.off("mousemove", onMove);
      map.off("mouseout", onOut);
    };
  }, [map]);

  useEffect(() => {
    const update = () => setPlaced(placedVertices(draw));
    draw.on("change", update);
    return () => draw.off("change", update);
  }, [draw]);

  if (tool === "select") return null;

  const { title, body } = hints[tool];
  const multiVertex = isMultiVertexTool(tool);
  const min = multiVertex ? MIN_POINTS[tool] : 0;
  const ready = placed >= min;
  const ai = tool === AREA_MODE;

  return (
    <div className="ui-panel pointer-events-none absolute right-3 top-3 z-10 w-72 p-3 text-[11px] text-slate-200">
      <div className="flex items-baseline justify-between gap-2 border-b border-[var(--ui-line)] pb-1.5">
        <p className="text-[10px] uppercase tracking-[0.16em] text-slate-100">
          {title}
        </p>
        {ai && (
          <span className="border border-[rgb(var(--ui-amber-rgb)/0.5)] px-1 py-px text-[8px] uppercase tracking-[0.14em] text-[var(--ui-amber)]">
            Analyse
          </span>
        )}
      </div>

      <p className="mt-2 leading-relaxed text-[var(--ui-muted)]">
        {body}
        {multiVertex && (
          <>
            {" "}
            <span className="text-slate-100">Right-click</span> to finish.
          </>
        )}
      </p>

      {multiVertex && (
        <p
          className={`mt-1.5 text-[10px] uppercase tracking-[0.08em] tabular-nums ${
            ready ? "text-[var(--ui-green)]" : "text-[var(--ui-amber)]"
          }`}
        >
          {placed} / {min} points placed
          {ready && " · ready"}
        </p>
      )}

      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 border border-[var(--ui-line)] bg-black/20 px-2 py-1 font-mono text-[10px]">
        <dt className="text-[var(--ui-dim)]">Lng</dt>
        <dd className="text-right tabular-nums">
          {cursor ? cursor.lng.toFixed(6) : "—"}
        </dd>
        <dt className="text-[var(--ui-dim)]">Lat</dt>
        <dd className="text-right tabular-nums">
          {cursor ? cursor.lat.toFixed(6) : "—"}
        </dd>
      </dl>

      <p className="mt-2 text-[9px] uppercase tracking-[0.1em] text-[var(--ui-dim)]">
        Esc to cancel
      </p>
    </div>
  );
}
