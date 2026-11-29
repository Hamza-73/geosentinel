import type { Map } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import type { TerraDraw } from "terra-draw";
import { AREA_MODE } from "./drawing";

/** Must match the amber of the area fill in page.tsx. */
export const AREA_OUTLINE_COLOR = "#e8a33d";

const SOURCE = "aoi-outline";
const LAYER = "aoi-outline-line";

/**
 * Mirror the area-of-interest polygon (also while it's being drawn) into a
 * dashed MapLibre line. Terra Draw draws the fill and handles; it can't
 * dash outlines, so its own outline is hidden.
 */
export function syncAreaOutline(map: Map, draw: TerraDraw) {
  const data: FeatureCollection = {
    type: "FeatureCollection",
    features: draw
      .getSnapshot()
      .filter((f) => f.properties.mode === AREA_MODE && f.geometry.type === "Polygon")
      .map((f) => ({ type: "Feature", geometry: f.geometry, properties: {} })),
  };

  const source = map.getSource(SOURCE);
  if (source && "setData" in source) {
    (source as { setData: (d: FeatureCollection) => void }).setData(data);
    return;
  }

  map.addSource(SOURCE, { type: "geojson", data });
  // Below Terra Draw's layers, so vertex handles stay on top.
  const firstDrawLayer = map.getStyle().layers.find((l) => l.id.startsWith("td-"))?.id;
  map.addLayer(
    {
      id: LAYER,
      type: "line",
      source: SOURCE,
      paint: {
        "line-color": AREA_OUTLINE_COLOR,
        "line-width": 2,
        "line-dasharray": [3, 2],
      },
    },
    firstDrawLayer,
  );
}
