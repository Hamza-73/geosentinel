"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Polygon } from "geojson";
import { type MapMouseEvent, Popup } from "maplibre-gl";
import MapView, { type MapReady } from "@/components/map/page";
import MapToolbar from "@/components/map/MapToolbar";
import BrandPanel from "@/components/map/BrandPanel";
// import MapReadout from "@/components/map/MapReadout";
import DrawAreaLabel from "@/components/map/DrawAreaLabel";
import { syncAreaOutline } from "@/components/map/areaOutline";
import {
  addJobResult,
  fillLayerId,
  prettyLabel,
  removeJobResult,
  hasJobResult,
  setJobResultVisible,
} from "@/components/map/resultLayers";
import {
  type ExportFormat,
  exportCSV,
  exportGeoJSON,
  exportPNG,
} from "@/lib/exports";
import Sidebar, { SIDEBAR_WIDTH } from "@/components/Sidebar/page";
import BootScreen from "@/components/BootScreen";
import { LIVE_ANALYSIS, SAMPLE_VIEW, sampleJobs } from "@/lib/samples";
import { MAPTILER_KEY } from "@/lib/maptiler";
import {
  AREA_MODE,
  type AnalysisInput,
  type AnalysisJob,
  type AnalysisKind,
  type DrawTool,
  polygonBounds,
} from "@/components/map/drawing";

/** Room around an area when zooming to it (px): the panel covers the right
 *  on desktop and the bottom (as a sheet) on phones. */
const fitPadding = () =>
  window.innerWidth < 768
    ? { top: 70, bottom: Math.round(window.innerHeight * 0.4) + 20, left: 70, right: 30 }
    : { top: 80, bottom: 80, left: 110, right: SIDEBAR_WIDTH + 60 };

export default function MapWorkspace() {
  const [ready, setReady] = useState<MapReady | null>(null);

  // Loading screen steps: page started → map + tools ready → first imagery drawn.
  const [started, setStarted] = useState(false);
  const [imageryShown, setImageryShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setStarted(true), 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const m = ready?.map;
    if (!m) return;
    // "idle" = everything in view has been loaded and drawn.
    const onIdle = () => setImageryShown(true);
    m.once("idle", onIdle);
    return () => {
      m.off("idle", onIdle);
    };
  }, [ready]);
  const [tool, setTool] = useState<DrawTool>("select");
  /** The area of interest the analyses run on. */
  const [area, setArea] = useState<AnalysisInput | null>(null);
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);

  // Latest area for Terra Draw event handlers (which aren't re-bound on
  // every render).
  const areaRef = useRef(area);
  useEffect(() => {
    areaRef.current = area;
  }, [area]);

  const draw = ready?.draw;
  const map = ready?.map;
  const drawing = tool === AREA_MODE;

  const changeTool = useCallback(
    (next: DrawTool) => {
      draw?.setMode(next);
      setTool(next);
    },
    [draw],
  );

  useEffect(() => {
    if (!draw) return;

    // One area at a time: once it's finished, go back to select mode so
    // clicks edit instead of draw.
    const onFinish = (id: string | number, context: { mode: string }) => {
      if (context.mode === AREA_MODE) {
        const feature = draw.getSnapshotFeature(id);
        if (feature) {
          // A new area replaces the old one.
          const old = areaRef.current;
          if (old && old.featureId !== id && draw.getSnapshotFeature(old.featureId)) {
            draw.removeFeatures([old.featureId]);
          }
          setArea({ featureId: id, geometry: feature.geometry as Polygon });
        }
      }

      if (draw.getMode() !== "select") {
        // Defer so Terra Draw finishes its own bookkeeping before the switch.
        setTimeout(() => changeTool("select"), 0);
      }
    };

    // Keep the area in sync when it's edited on the map, and drop it if the
    // feature is deleted.
    const onChange = (ids: (string | number)[], type: string) => {
      if (type !== "update" && type !== "delete") return;
      setArea((prev) => {
        if (!prev || !ids.includes(prev.featureId)) return prev;
        const feature = draw.getSnapshotFeature(prev.featureId);
        return feature ? { ...prev, geometry: feature.geometry as Polygon } : null;
      });
    };

    draw.on("change", onChange);
    draw.on("finish", onFinish);
    return () => {
      draw.off("change", onChange);
      draw.off("finish", onFinish);
    };
  }, [draw, changeTool]);

  // Dashed amber outline under the area (Terra Draw can't dash lines).
  useEffect(() => {
    if (!draw || !map) return;
    const update = () => syncAreaOutline(map, draw);
    update();
    draw.on("change", update);
    return () => draw.off("change", update);
  }, [draw, map]);

  // Esc leaves the current drawing tool (Terra Draw discards the
  // unfinished shape itself).
  useEffect(() => {
    if (tool === "select") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") changeTool("select");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool, changeTool]);

  const handleDrawArea = () => changeTool(AREA_MODE);
  const handleCancelDraw = () => changeTool("select");

  const handleClearArea = () => {
    if (area && draw?.getSnapshotFeature(area.featureId)) {
      draw.removeFeatures([area.featureId]);
    }
    setArea(null);
  };

  const fitTo = (polygon: Polygon) =>
    map?.fitBounds(polygonBounds(polygon), {
      padding: fitPadding(),
      maxZoom: 19.5,
      duration: 900,
    });

  // While live analysis is off, show the sample results and frame them.
  // Added after mount so server and client HTML match (times are local).
  useEffect(() => {
    if (LIVE_ANALYSIS) return;
    const t = setTimeout(() => setJobs(sampleJobs(Date.now())), 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (LIVE_ANALYSIS || !map) return;
    map.fitBounds(polygonBounds(SAMPLE_VIEW), { padding: fitPadding(), maxZoom: 19.5, duration: 0 });
  }, [map]);

  const handleFocusArea = () => {
    if (area) fitTo(area.geometry);
  };

  const handleFocusJob = (id: string) => {
    const job = jobs.find((j) => j.id === id);
    if (job?.geometry.type === "Polygon") fitTo(job.geometry);
  };

  /** Jobs cancelled while their POST was still in flight. */
  const cancelledEarly = useRef(new Set<string>());

  const updateJob = (id: string, patch: Partial<AnalysisJob>) =>
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  const handleStart = async (kind: AnalysisKind) => {
    if (!area) return;
    const input = area;

    // Show the card immediately; swap in the server id once created.
    const tempId = `pending-${crypto.randomUUID()}`;
    setJobs((prev) => [
      {
        id: tempId,
        kind,
        geometry: input.geometry,
        featureId: input.featureId,
        status: "starting",
        progress: 0,
        createdAt: Date.now(),
      },
      ...prev,
    ]);

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, polygon: input.geometry }),
      });
      const body = await res.json();
      if (cancelledEarly.current.has(tempId)) {
        // Cancelled before the server answered: cancel it there too.
        cancelledEarly.current.delete(tempId);
        if (res.ok) fetch(`/api/jobs/${body.id}`, { method: "DELETE" }).catch(() => {});
        return;
      }
      if (!res.ok) {
        updateJob(tempId, { status: "error", error: body.error ?? `HTTP ${res.status}` });
        return;
      }
      updateJob(tempId, {
        id: body.id,
        status: body.status,
        progress: body.progress ?? 0,
      });
    } catch {
      updateJob(tempId, { status: "error", error: "Network error: could not reach the server." });
    }
  };

  // Poll active jobs until they finish.
  const activeIds = jobs
    .filter((j) => j.status === "queued" || j.status === "running")
    .map((j) => j.id)
    .join(",");

  useEffect(() => {
    if (!activeIds) return;
    const ids = activeIds.split(",");
    let stopped = false;

    const poll = async () => {
      await Promise.all(
        ids.map(async (id) => {
          try {
            const res = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
            if (stopped) return;
            if (res.status === 404) {
              // Deleted from the database: stop waiting for it.
              updateJob(id, { status: "error", error: "This job no longer exists." });
              return;
            }
            if (!res.ok) return;
            const job = await res.json();
            updateJob(id, {
              status: job.status,
              progress: job.progress,
              message: job.message,
              error: job.error,
              stats: job.stats,
              result: job.result,
            });
          } catch {
            // Transient network error: try again on the next tick.
          }
        }),
      );
    };

    poll();
    const timer = setInterval(poll, 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [activeIds]);

  /** Jobs whose results the user has hidden on the map. */
  const [hiddenResults, setHiddenResults] = useState<Set<string>>(new Set());
  const handleToggleResult = (id: string) =>
    setHiddenResults((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Draw finished results on the map (shown or hidden); remove layers of
  // removed jobs.
  const drawnResults = useRef(new Set<string>());
  useEffect(() => {
    if (!map) return;
    const wanted = new Set<string>();
    for (const job of jobs) {
      if (job.status === "done" && job.result) {
        wanted.add(job.id);
        addJobResult(map, job.id, job.kind, job.result);
        setJobResultVisible(map, job.id, !hiddenResults.has(job.id));
      }
    }
    for (const id of drawnResults.current) {
      if (!wanted.has(id)) removeJobResult(map, id);
    }
    drawnResults.current = wanted;
  }, [map, jobs, hiddenResults]);

  // Once a job succeeds, remove the area it was drawn from (its results
  // replace it). Only that exact feature: a newer area drawn meanwhile stays.
  const clearedJobs = useRef(new Set<string>());
  useEffect(() => {
    if (!draw) return;
    for (const job of jobs) {
      if (job.status !== "done" || job.featureId == null) continue;
      if (clearedJobs.current.has(job.id)) continue;
      clearedJobs.current.add(job.id);

      const { featureId } = job;
      if (draw.getSnapshotFeature(featureId)) draw.removeFeatures([featureId]);
      setArea((prev) => (prev?.featureId === featureId ? null : prev));
    }
  }, [draw, jobs]);

  // Click a result to see its label and confidence.
  const resultLayerKey = jobs
    .filter((j) => j.status === "done" && j.result)
    .map((j) => fillLayerId(j.id))
    .join(",");
  useEffect(() => {
    if (!map || !resultLayerKey) return;
    const layers = resultLayerKey.split(",");
    const popup = new Popup({ closeButton: false, offset: 8 });
    const onClick = (e: MapMouseEvent) => {
      if (tool !== "select") return;
      const f = map
        .queryRenderedFeatures(e.point, { layers: layers.filter((l) => map.getLayer(l)) })
        .at(0);
      if (!f) {
        popup.remove();
        return;
      }
      const label = prettyLabel(String(f.properties?.label ?? "object"));
      const conf = Number(f.properties?.confidence ?? 0);
      popup
        .setLngLat(e.lngLat)
        .setText(`${label} · ${(conf * 100).toFixed(0)}%`)
        .addTo(map);
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
      popup.remove();
    };
  }, [map, resultLayerKey, tool]);

  const handleCancelJob = async (id: string) => {
    if (id.startsWith("pending-")) {
      // Not created on the server yet; handleStart cancels it once it is.
      cancelledEarly.current.add(id);
      updateJob(id, { status: "cancelled" });
      return;
    }
    try {
      const res = await fetch(`/api/jobs/${id}`, { method: "DELETE" });
      const body = await res.json();
      // 409 = it finished first; the next poll / current state shows that.
      if (res.ok) updateJob(id, { status: "cancelled", message: null });
      else if (body.status) updateJob(id, { status: body.status });
    } catch {
      updateJob(id, { error: "Could not cancel (network error)." });
    }
  };

  const handleDownloadJob = async (id: string, format: ExportFormat) => {
    const job = jobs.find((j) => j.id === id);
    if (!job?.result) return;
    if (format === "geojson") exportGeoJSON(job);
    else if (format === "csv") exportCSV(job);
    else if (map) {
      // Results must be on the map (and visible) for the snapshot.
      if (!hasJobResult(map, job.id)) addJobResult(map, job.id, job.kind, job.result);
      const hidden = hiddenResults.has(job.id);
      if (hidden) setJobResultVisible(map, job.id, true);
      try {
        await exportPNG(map, job);
      } finally {
        if (hidden) setJobResultVisible(map, job.id, false);
      }
    }
  };

  const handleRemoveJob = (id: string) => {
    const job = jobs.find((j) => j.id === id);
    if (job && (job.status === "queued" || job.status === "running")) {
      // Stop the worker too; fire-and-forget.
      fetch(`/api/jobs/${id}`, { method: "DELETE" }).catch(() => {});
    }
    setJobs((prev) => prev.filter((j) => j.id !== id));
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[var(--background)]">
      <main className="absolute inset-0">
        <MapView onReady={setReady} />
        <BrandPanel />
        {ready && (
          <>
            <MapToolbar
              map={ready.map}
              draw={ready.draw}
              drawing={drawing}
              hasArea={area !== null}
              onDraw={handleDrawArea}
              onCancelDraw={handleCancelDraw}
              onClearArea={handleClearArea}
            />
            {/* Coordinates / zoom readout hidden for now.
            <MapReadout map={ready.map} className="right-[388px]" /> */}
            {drawing && <DrawAreaLabel map={ready.map} draw={ready.draw} />}
          </>
        )}
      </main>
      <Sidebar
        live={LIVE_ANALYSIS}
        area={area}
        drawing={drawing}
        jobs={jobs}
        disabled={!draw}
        onDrawArea={handleDrawArea}
        onCancelDraw={handleCancelDraw}
        onFinishDraw={() => ready?.finishDrawing()}
        onClearArea={handleClearArea}
        onFocusArea={handleFocusArea}
        onStart={handleStart}
        onFocusJob={handleFocusJob}
        onCancelJob={handleCancelJob}
        onDownloadJob={handleDownloadJob}
        onRemoveJob={handleRemoveJob}
        hiddenResults={hiddenResults}
        onToggleResult={handleToggleResult}
      />
      {MAPTILER_KEY && (
        <BootScreen
          steps={[
            { label: "Starting up", done: started },
            { label: "Loading map & tools", done: ready !== null },
            { label: "Fetching satellite imagery", done: imageryShown },
          ]}
        />
      )}
    </div>
  );
}
