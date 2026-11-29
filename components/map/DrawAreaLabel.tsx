"use client";

import { useEffect, useState } from "react";
import type { Map, MapMouseEvent } from "maplibre-gl";
import type { Polygon } from "geojson";
import type { TerraDraw } from "terra-draw";
import { formatAreaShort, polygonArea } from "./drawing";

/** While drawing, shows the live area of the shape next to the cursor. */
export default function DrawAreaLabel({ map, draw }: { map: Map; draw: TerraDraw }) {
  const [label, setLabel] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    const onMove = (e: MapMouseEvent) => {
      const shape = draw
        .getSnapshot()
        .find((f) => f.properties.currentlyDrawing && f.geometry.type === "Polygon");
      if (!shape) {
        setLabel(null);
        return;
      }
      const m2 = polygonArea(shape.geometry as Polygon);
      setLabel({ x: e.point.x, y: e.point.y, text: formatAreaShort(m2) });
    };
    const onOut = () => setLabel(null);
    map.on("mousemove", onMove);
    map.on("mouseout", onOut);
    return () => {
      map.off("mousemove", onMove);
      map.off("mouseout", onOut);
    };
  }, [map, draw]);

  if (!label) return null;
  return (
    <span
      className="pointer-events-none absolute z-10 whitespace-nowrap border border-[var(--ui-line-strong)] bg-[var(--ui-panel-solid)] px-1.5 py-0.5 font-mono text-[11px] text-slate-100"
      style={{ left: label.x + 14, top: label.y - 34 }}
    >
      {label.text}
    </span>
  );
}
