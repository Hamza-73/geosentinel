"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { Map, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { MAPTILER_KEY, satelliteStyle } from "@/lib/maptiler";
import { AREA_OUTLINE_COLOR } from "./areaOutline";
import { AREA_MODE, isMultiVertexTool, MIN_POINTS, placedVertices } from "./drawing";

/** Area of interest: amber (the UI accent), white handles. Its dashed
 *  outline is a separate MapLibre layer (see areaOutline.ts). */
const AREA_COLOR = AREA_OUTLINE_COLOR;
const HANDLE_COLOR = "#ffffff";

// Configure worker before creating any map
setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url,
  ).toString(),
);

const editable = {
  feature: {
    draggable: true,
    coordinates: { draggable: true, deletable: true, midpoints: true },
  },
};

// Right-click is reserved for finishing a line / polygon (handled below),
// so drawing modes must not treat it as "add a vertex".
const leftClickOnly = {
  leftClick: true,
  rightClick: false,
  contextMenu: false,
  onDragStart: true,
  onDrag: true,
  onDragEnd: true,
};

const keyEvents = { cancel: "Escape", finish: "Enter" };

export type MapReady = {
  map: Map;
  draw: TerraDraw;
  /** Finish the shape being drawn (if it has enough points). For touch
   *  screens, which have no right-click. Returns true if it finished. */
  finishDrawing: () => boolean;
};

type MapViewProps = {
  /** Called once the map and Terra Draw are ready, and with null on teardown. */
  onReady?: (ready: MapReady | null) => void;
};

export default function MapView({ onReady }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const notifyReady = useEffectEvent((ready: MapReady | null) =>
    onReady?.(ready),
  );

  useEffect(() => {
    if (!containerRef.current) return;

    if (!MAPTILER_KEY) return;

    const map = new Map({
      container: containerRef.current,
      style: satelliteStyle(MAPTILER_KEY),
      center: [-76.97980826241628, 38.89731761737541],
      zoom: 17,
      // No on-map attribution (the PNG export still credits MapTiler / OSM).
      attributionControl: false,
    });

    let draw: TerraDraw | null = null;

    map.on("load", () => {
      const lineMode = new TerraDrawLineStringMode({
        pointerEvents: leftClickOnly,
        keyEvents,
      });
      const polygonMode = new TerraDrawPolygonMode({
        pointerEvents: leftClickOnly,
        keyEvents,
      });

      // Area of interest for the AI analyses: a polygon under its own mode
      // name so it's tagged (properties.mode) and styled separately.
      const areaMode = new TerraDrawPolygonMode({
        modeName: AREA_MODE,
        pointerEvents: leftClickOnly,
        keyEvents,
        styles: {
          fillColor: AREA_COLOR,
          fillOpacity: 0.14,
          outlineColor: AREA_COLOR,
          outlineOpacity: 0,
          closingPointColor: HANDLE_COLOR,
          closingPointOutlineColor: AREA_COLOR,
        },
      });

      const finishable = {
        linestring: lineMode,
        polygon: polygonMode,
        area: areaMode,
      };

      draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPointMode({ pointerEvents: leftClickOnly }),
          lineMode,
          polygonMode,
          areaMode,
          new TerraDrawSelectMode({
            flags: {
              point: { feature: { draggable: true } },
              linestring: editable,
              polygon: editable,
              [AREA_MODE]: editable,
            },
            styles: {
              selectedPolygonColor: AREA_COLOR,
              selectedPolygonFillOpacity: 0.2,
              selectedPolygonOutlineColor: AREA_COLOR,
              selectedPolygonOutlineOpacity: 0,
              selectionPointColor: HANDLE_COLOR,
              selectionPointOutlineColor: AREA_COLOR,
              selectionPointOutlineWidth: 2,
              midPointColor: AREA_COLOR,
              midPointOutlineColor: HANDLE_COLOR,
            },
          }),
        ],
      });
      draw.start();
      draw.setMode("select");

      // Finish the line / polygon being drawn, once it has enough vertices.
      // Terra Draw only exposes finishing via its key handler, so trigger
      // that directly.
      const finishDrawing = () => {
        if (!draw) return false;
        const mode = draw.getMode();
        if (!isMultiVertexTool(mode)) return false;
        if (placedVertices(draw) < MIN_POINTS[mode]) return false;
        finishable[mode].onKeyUp({
          key: "Enter",
          heldKeys: [],
          preventDefault() {},
        });
        return true;
      };

      // Right-click finishes on desktop.
      map.on("contextmenu", (e) => {
        e.preventDefault();
        finishDrawing();
      });

      notifyReady({ map, draw, finishDrawing });
    });

    return () => {
      notifyReady(null);
      if (draw?.enabled) draw.stop();
      map.remove();
    };
  }, []);

  if (!MAPTILER_KEY) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--background)] p-6 text-center text-sm text-[var(--ui-muted)]">
        <p>
          MapTiler API key missing. Add{" "}
          <code className="font-mono text-[var(--ui-amber)]">NEXT_PUBLIC_MAPTILER_KEY</code>{" "}
          to <code className="font-mono text-[var(--ui-amber)]">.env.local</code> and
          restart the dev server.
        </p>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
