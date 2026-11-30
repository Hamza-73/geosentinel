import type { TerraDraw } from "terra-draw";
import type { FeatureCollection, Point, Polygon } from "geojson";

/**
 * "select" is the idle mode: clicking a feature selects it for editing.
 * "area" draws the area of interest that the AI analyses run on.
 */
export type DrawTool = "select" | "point" | "linestring" | "polygon" | "area";

export type AnalysisKind = "segment" | "detect";

export const AREA_MODE = "area";

/** The area of interest currently drawn on the map. */
export type AnalysisInput = {
  /** Terra Draw feature id. */
  featureId: string | number;
  geometry: Polygon;
};

/**
 * "starting" is client-only (POST in flight); the rest mirror the `jobs`
 * table status.
 */
export type JobStatus =
  | "starting"
  | "queued"
  | "running"
  | "done"
  | "error"
  | "cancelled";

export const isActiveStatus = (s: JobStatus) =>
  s === "starting" || s === "queued" || s === "running";

/** A started analysis job, kept in sync with GET /api/jobs/:id. */
export type AnalysisJob = {
  id: string;
  kind: AnalysisKind;
  /** Snapshot of the input at the moment the job was started. */
  geometry: Point | Polygon;
  /** Terra Draw feature the job was started from (removed once it's done). */
  featureId?: string | number;
  /** A built-in sample result (shown while live analysis is off). */
  sample?: boolean;
  status: JobStatus;
  /** 0..1 */
  progress: number;
  message?: string | null;
  error?: string | null;
  /** label → count, when done */
  stats?: Record<string, number> | null;
  /** Result GeoJSON, when done */
  result?: FeatureCollection | null;
  createdAt: number;
};

// ── Area ──────────────────────────────────────────────────────────────

const EARTH_RADIUS = 6371008.8; // metres (mean radius)
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Geodesic area of a closed lng/lat ring in m² (spherical approximation). */
function ringArea(ring: number[][]): number {
  const n = ring.length;
  if (n <= 2) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const lower = ring[i];
    const middle = ring[(i + 1) % n];
    const upper = ring[(i + 2) % n];
    total += (rad(upper[0]) - rad(lower[0])) * Math.sin(rad(middle[1]));
  }
  return Math.abs((total * EARTH_RADIUS * EARTH_RADIUS) / 2);
}

/** Area of a polygon (outer ring minus holes) in m². */
export function polygonArea(polygon: Polygon): number {
  const [outer, ...holes] = polygon.coordinates;
  return holes.reduce((a, h) => a - ringArea(h), ringArea(outer));
}

const nf = (max: number) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: max });

export function formatArea(m2: number) {
  return {
    m2: `${nf(0).format(m2)} m²`,
    ha: `${nf(2).format(m2 / 10_000)} ha`,
    km2: `${nf(3).format(m2 / 1_000_000)} km²`,
  };
}

export function formatLngLat([lng, lat]: number[]) {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/** Area as one short, readable value (m² when small, km² when large). */
export function formatAreaShort(m2: number) {
  return m2 < 100_000
    ? `${nf(0).format(m2)} m²`
    : `${nf(m2 < 10_000_000 ? 3 : 1).format(m2 / 1_000_000)} km²`;
}

/** Rough centre of a polygon (mean of its outer ring), as [lng, lat]. */
export function polygonCenter(polygon: Polygon): [number, number] {
  const ring = polygon.coordinates[0].slice(0, -1);
  const sum = ring.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}

/** [[west, south], [east, north]] of a polygon. */
export function polygonBounds(polygon: Polygon): [[number, number], [number, number]] {
  const xs = polygon.coordinates[0].map((c) => c[0]);
  const ys = polygon.coordinates[0].map((c) => c[1]);
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}

export type FeatureCounts = {
  point: number;
  linestring: number;
  polygon: number;
};

export const emptyCounts: FeatureCounts = { point: 0, linestring: 0, polygon: 0 };

/** Minimum vertices before a line / polygon can be finished. */
export const MIN_POINTS = {
  linestring: 2,
  polygon: 3,
  area: 3,
} as const;

export type MultiVertexTool = keyof typeof MIN_POINTS;

export const isMultiVertexTool = (tool: string): tool is MultiVertexTool =>
  tool in MIN_POINTS;

// Terra Draw keeps editing helpers (vertex handles, midpoints, etc.) in the
// same store as real features, so skip those when counting.
const guidanceProps = [
  "currentlyDrawing",
  "midPoint",
  "selectionPoint",
  "closingPoint",
  "snappingPoint",
  "coordinatePoint",
];

export function countFeatures(draw: TerraDraw): FeatureCounts {
  const counts = { ...emptyCounts };
  for (const f of draw.getSnapshot()) {
    if (guidanceProps.some((p) => f.properties[p])) continue;
    // The area of interest is shown separately, not as a drawn feature.
    if (f.properties.mode === AREA_MODE) continue;
    if (f.geometry.type === "Point") counts.point++;
    else if (f.geometry.type === "LineString") counts.linestring++;
    else if (f.geometry.type === "Polygon") counts.polygon++;
  }
  return counts;
}

/**
 * Number of vertices the user has placed on the line / polygon currently
 * being drawn, or 0 if nothing is in progress.
 */
export function placedVertices(draw: TerraDraw): number {
  const f = draw.getSnapshot().find((f) => f.properties.currentlyDrawing);
  if (!f) return 0;

  const committed = f.properties.committedCoordinateCount;
  if (typeof committed === "number") return committed;

  // While drawing, the last vertex follows the cursor and isn't placed yet.
  if (f.geometry.type === "LineString") {
    return f.geometry.coordinates.length - 1;
  }
  if (f.geometry.type === "Polygon") {
    // Ring is [...placed, cursor, first] while drawing.
    return Math.max(0, f.geometry.coordinates[0].length - 2);
  }
  return 0;
}
