"use client";

import { useEffect, useState } from "react";
import type { Map, MapMouseEvent } from "maplibre-gl";

/** 35.2125 → 35° 12' 45" */
function dms(value: number) {
  const abs = Math.abs(value);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  const s = Math.round(((abs - d) * 60 - m) * 60);
  // Rounding can give 60"; carry it.
  const [mm, ss] = s === 60 ? [m + 1, 0] : [m, s];
  const [dd, m2] = mm === 60 ? [d + 1, 0] : [d, mm];
  return `${dd}° ${String(m2).padStart(2, "0")}' ${String(ss).padStart(2, "0")}"`;
}

/** Cursor position (or map centre) and zoom, bottom-right of the map. */
export default function MapReadout({ map, className = "" }: { map: Map; className?: string }) {
  const [pos, setPos] = useState(() => map.getCenter());
  const [zoom, setZoom] = useState(() => map.getZoom());

  useEffect(() => {
    const onMove = (e: MapMouseEvent) => setPos(e.lngLat);
    const onOut = () => setPos(map.getCenter());
    const onZoom = () => setZoom(map.getZoom());
    map.on("mousemove", onMove);
    map.on("mouseout", onOut);
    map.on("zoom", onZoom);
    return () => {
      map.off("mousemove", onMove);
      map.off("mouseout", onOut);
      map.off("zoom", onZoom);
    };
  }, [map]);

  const pill = "ui-panel px-3 py-1.5 text-[15px] tabular-nums text-slate-100";

  return (
    <div className={`pointer-events-none absolute bottom-3 z-10 flex gap-1.5 ${className}`}>
      <span className={pill}>
        {pos.lat >= 0 ? "N" : "S"} {dms(pos.lat)} <span className="ui-sep">{"//"}</span>{" "}
        {pos.lng >= 0 ? "E" : "W"} {dms(pos.lng)}
      </span>
      <span className={pill}>ZOOM {zoom.toFixed(1)}</span>
    </div>
  );
}
