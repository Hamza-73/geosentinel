import type { FeatureCollection, Polygon } from "geojson";
import type { AnalysisJob, AnalysisKind } from "@/components/map/drawing";
import detect from "./samples/detect.json";
import segment from "./samples/segment.json";

/**
 * Live analysis needs the AI worker. Until it's deployed, the app shows
 * sample results instead and the Run button is disabled.
 * Set NEXT_PUBLIC_LIVE_ANALYSIS=1 (e.g. in .env.local) to turn it on.
 */
export const LIVE_ANALYSIS = process.env.NEXT_PUBLIC_LIVE_ANALYSIS === "1";

type Sample = {
  geometry: Polygon;
  stats: Record<string, number>;
  result: FeatureCollection;
};

/**
 * Read a sample file. Two layouts are accepted:
 * - a GeoJSON file downloaded from the app (results + a `geosentinel`
 *   member with the area and counts), so any export can be dropped in;
 * - `{ geometry, stats, result }`.
 */
function readSample(raw: unknown): Sample {
  const r = raw as Record<string, unknown>;
  if (r.type === "FeatureCollection" && r.geosentinel) {
    const meta = r.geosentinel as { area: Polygon; counts: Record<string, number> };
    return {
      geometry: meta.area,
      stats: meta.counts,
      result: { type: "FeatureCollection", features: r.features as FeatureCollection["features"] },
    };
  }
  return raw as Sample;
}

/** Real results from earlier runs: detection in Washington DC (around a
 *  football field) and segmentation of two planes in Arizona, kept apart. */
const SAMPLES: [AnalysisKind, Sample][] = [
  ["segment", readSample(segment)],
  ["detect", readSample(detect)],
];

/** The sample results as finished jobs, newest first. */
export function sampleJobs(now: number): AnalysisJob[] {
  return SAMPLES.map(([kind, s], i) => ({
    id: `sample-${kind}`,
    kind,
    geometry: s.geometry,
    status: "done",
    progress: 1,
    stats: s.stats,
    result: s.result,
    createdAt: now - i * 60_000,
    sample: true,
  }));
}

/** Area shown first: the detection sample's area. */
export const SAMPLE_VIEW = readSample(detect).geometry;
