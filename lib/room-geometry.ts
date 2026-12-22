import type { DrawingPoint, WallSegment } from "@/lib/drawings";

export type PlanRoom = {
  id: string;
  areaSquareMeters: number;
  perimeterMeters: number;
  points: DrawingPoint[];
};

type SegmentWork = { start: DrawingPoint; end: DrawingPoint; cuts: number[] };
const EPSILON = 1e-8;
const NODE_PRECISION = 10_000;

function cross(ax: number, ay: number, bx: number, by: number) {
  return ax * by - ay * bx;
}
function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}
function pointKey(point: DrawingPoint) {
  return `${Math.round(point.x * NODE_PRECISION)},${Math.round(point.y * NODE_PRECISION)}`;
}

/**
 * Split wall centerlines at every proper intersection and collinear overlap endpoint.
 * This turns a drawing into a planar graph before face extraction.
 */
function splitAtIntersections(walls: WallSegment[]): SegmentWork[] {
  const segments: SegmentWork[] = walls.flatMap(wall => {
    const values = [wall.start.x, wall.start.y, wall.end.x, wall.end.y];
    if (!values.every(Number.isFinite)) return [];
    if (Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) <= EPSILON) return [];
    return [{ start: wall.start, end: wall.end, cuts: [0, 1] }];
  });

  for (let i = 0; i < segments.length; i += 1) {
    const a = segments[i];
    const rx = a.end.x - a.start.x;
    const ry = a.end.y - a.start.y;
    const rr = rx * rx + ry * ry;
    for (let j = i + 1; j < segments.length; j += 1) {
      const b = segments[j];
      const sx = b.end.x - b.start.x;
      const sy = b.end.y - b.start.y;
      const qx = b.start.x - a.start.x;
      const qy = b.start.y - a.start.y;
      const denominator = cross(rx, ry, sx, sy);
      if (Math.abs(denominator) > EPSILON) {
        const t = cross(qx, qy, sx, sy) / denominator;
        const u = cross(qx, qy, rx, ry) / denominator;
        if (t >= -EPSILON && t <= 1 + EPSILON && u >= -EPSILON && u <= 1 + EPSILON) {
          a.cuts.push(clamp01(t));
          b.cuts.push(clamp01(u));
        }
        continue;
      }
      if (Math.abs(cross(qx, qy, rx, ry)) > EPSILON) continue;

      // Collinear segments: insert the endpoints of either segment that fall on the other.
      const projectA = (point: DrawingPoint) => ((point.x - a.start.x) * rx + (point.y - a.start.y) * ry) / rr;
      const ss = sx * sx + sy * sy;
      const projectB = (point: DrawingPoint) => ((point.x - b.start.x) * sx + (point.y - b.start.y) * sy) / ss;
      for (const point of [b.start, b.end]) {
        const t = projectA(point);
        if (t >= -EPSILON && t <= 1 + EPSILON) a.cuts.push(clamp01(t));
      }
      for (const point of [a.start, a.end]) {
        const u = projectB(point);
        if (u >= -EPSILON && u <= 1 + EPSILON) b.cuts.push(clamp01(u));
      }
    }
  }
  return segments;
}

/** Detects bounded faces in a planar wall graph, including rooms meeting at T/cross junctions. */
export function findPlanRooms(walls: WallSegment[]): PlanRoom[] {
  const points = new Map<string, DrawingPoint>();
  const adjacency = new Map<string, Set<string>>();
  const edges = new Set<string>();
  const node = (point: DrawingPoint) => {
    const normalized = {
      x: Math.round(point.x * NODE_PRECISION) / NODE_PRECISION,
      y: Math.round(point.y * NODE_PRECISION) / NODE_PRECISION,
    };
    const key = pointKey(normalized);
    if (!points.has(key)) points.set(key, normalized);
    if (!adjacency.has(key)) adjacency.set(key, new Set());
    return key;
  };

  for (const segment of splitAtIntersections(walls)) {
    const dx = segment.end.x - segment.start.x;
    const dy = segment.end.y - segment.start.y;
    const cuts = [...segment.cuts].sort((a, b) => a - b)
      .filter((value, index, all) => index === 0 || Math.abs(value - all[index - 1]) > EPSILON);
    for (let index = 1; index < cuts.length; index += 1) {
      const t0 = cuts[index - 1];
      const t1 = cuts[index];
      if (t1 - t0 <= EPSILON) continue;
      const from = node({ x: segment.start.x + dx * t0, y: segment.start.y + dy * t0 });
      const to = node({ x: segment.start.x + dx * t1, y: segment.start.y + dy * t1 });
      if (from === to) continue;
      const edgeKey = from < to ? `${from}|${to}` : `${to}|${from}`;
      if (edges.has(edgeKey)) continue;
      edges.add(edgeKey);
      adjacency.get(from)!.add(to);
      adjacency.get(to)!.add(from);
    }
  }

  // Remove bridge edges: a dangling wall cannot bound a room and must not inflate its perimeter.
  const discovery = new Map<string, number>();
  const low = new Map<string, number>();
  const bridges = new Set<string>();
  let clock = 0;
  const edgeIdentity = (a: string, b: string) => a < b ? `${a}|${b}` : `${b}|${a}`;
  const visit = (current: string, parent: string | null) => {
    clock += 1;
    discovery.set(current, clock);
    low.set(current, clock);
    for (const next of adjacency.get(current) ?? []) {
      if (next === parent) continue;
      if (!discovery.has(next)) {
        visit(next, current);
        low.set(current, Math.min(low.get(current)!, low.get(next)!));
        if (low.get(next)! > discovery.get(current)!) bridges.add(edgeIdentity(current, next));
      } else {
        low.set(current, Math.min(low.get(current)!, discovery.get(next)!));
      }
    }
  };
  for (const key of adjacency.keys()) if (!discovery.has(key)) visit(key, null);
  for (const edge of bridges) {
    const [a, b] = edge.split("|");
    adjacency.get(a)?.delete(b);
    adjacency.get(b)?.delete(a);
  }

  const orderedNeighbors = new Map<string, string[]>();
  for (const [key, neighbors] of adjacency) {
    const origin = points.get(key)!;
    orderedNeighbors.set(key, [...neighbors].sort((left, right) => {
      const a = points.get(left)!;
      const b = points.get(right)!;
      return Math.atan2(a.y - origin.y, a.x - origin.x) - Math.atan2(b.y - origin.y, b.x - origin.x);
    }));
  }

  const visited = new Set<string>();
  const rooms: PlanRoom[] = [];
  const roomKeys = new Set<string>();
  const directedKey = (from: string, to: string) => `${from}>${to}`;
  const maxSteps = Math.max(8, edges.size * 2 + 2);

  for (const [fromStart, neighbors] of orderedNeighbors) {
    for (const toStart of neighbors) {
      const startEdge = directedKey(fromStart, toStart);
      if (visited.has(startEdge)) continue;
      let from = fromStart;
      let to = toStart;
      const polygonKeys: string[] = [];
      let closed = false;

      for (let step = 0; step < maxSteps; step += 1) {
        const edge = directedKey(from, to);
        if (edge === startEdge && polygonKeys.length > 0) {
          closed = true;
          break;
        }
        if (visited.has(edge)) break;
        visited.add(edge);
        polygonKeys.push(from);

        const around = orderedNeighbors.get(to) ?? [];
        const reverseIndex = around.indexOf(from);
        if (reverseIndex < 0 || around.length < 2) break;
        const nextIndex = (reverseIndex - 1 + around.length) % around.length;
        const next = around[nextIndex];
        from = to;
        to = next;
      }

      if (!closed || polygonKeys.length < 3) continue;
      const polygon = polygonKeys.map(key => points.get(key)!).filter(Boolean);
      let twiceArea = 0;
      let perimeter = 0;
      for (let index = 0; index < polygon.length; index += 1) {
        const a = polygon[index];
        const b = polygon[(index + 1) % polygon.length];
        twiceArea += a.x * b.y - b.x * a.y;
        perimeter += Math.hypot(b.x - a.x, b.y - a.y);
      }
      const signedArea = twiceArea / 2;
      // With the clockwise-next half-edge rule, bounded faces are counter-clockwise.
      if (signedArea <= 0.01) continue;
      const identity = [...polygonKeys].sort().join("|");
      if (roomKeys.has(identity)) continue;
      roomKeys.add(identity);
      rooms.push({
        id: `room-${identity}`,
        areaSquareMeters: signedArea,
        perimeterMeters: perimeter,
        points: polygon,
      });
    }
  }

  return rooms.sort((a, b) => a.id.localeCompare(b.id));
}
