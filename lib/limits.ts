/**
 * Max area per analysis, in m². Shared by the API (validation) and the UI
 * (shown before starting), so it has no server-only imports.
 */
export const MAX_AREA_M2 = {
  detect: 1_000_000, // 1 km²
  segment: 50_000, // 0.05 km²
} as const;
