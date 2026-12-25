import type { WallSegment } from "@/lib/drawings";
import type { FlooraLayout, FlooraPoint } from "./floora-dsl";

export type FlooraImportOptions = {
  /** Number of FLOORA coordinate units per meter. Must be established from source metadata. */
  unitsPerMeter: number;
  /** Include inner rings (holes) as boundaries. Defaults to true. */
  includeHoles?: boolean;
};

function pointKey(point: FlooraPoint, scale: number): string {
  return `${(point.x / scale).toFixed(5)},${(point.y / scale).toFixed(5)}`;
}

/**
 * Converts FLOORA polygon boundaries to Archon's meter-based wall segments.
 * An explicit scale is mandatory; FLOORA coordinates must never be guessed to be meters.
 * Shared edges are de-duplicated independent of direction.
 */
export function flooraLayoutToWalls(layout: FlooraLayout, options: FlooraImportOptions): WallSegment[] {
  if (!Number.isFinite(options.unitsPerMeter) || options.unitsPerMeter <= 0) {
    throw new Error("unitsPerMeter must be a positive finite number.");
  }
  const includeHoles = options.includeHoles ?? true;
  const polygons = [
    ...layout.massing.map(item => ({ coordinates: item.coordinates, holes: item.holes })),
    ...layout.spaces.map(item => ({ coordinates: item.coordinates, holes: item.holes })),
  ];
  const walls: WallSegment[] = [];
  const seen = new Set<string>();
  for (const [polygonIndex, polygon] of polygons.entries()) {
    const rings = [polygon.coordinates, ...(includeHoles ? polygon.holes : [])];
    for (const [ringIndex, ring] of rings.entries()) {
      if (ring.length < 3) continue;
      for (let index = 0; index < ring.length; index += 1) {
        const a = ring[index];
        const b = ring[(index + 1) % ring.length];
        if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) continue;
        const start = { x: a.x / options.unitsPerMeter, y: a.y / options.unitsPerMeter };
        const end = { x: b.x / options.unitsPerMeter, y: b.y / options.unitsPerMeter };
        if (Math.hypot(end.x - start.x, end.y - start.y) < 0.001) continue;
        const aKey = pointKey(a, options.unitsPerMeter);
        const bKey = pointKey(b, options.unitsPerMeter);
        const key = aKey < bKey ? `${aKey}|${bKey}` : `${bKey}|${aKey}`;
        if (seen.has(key)) continue;
        seen.add(key);
        walls.push({
          id: `floora-${polygonIndex}-ring-${ringIndex}-edge-${index}`,
          start,
          end,
        });
      }
    }
  }
  return walls;
}
