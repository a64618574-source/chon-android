import AsyncStorage from "@react-native-async-storage/async-storage";

const DRAWING_KEY_PREFIX = "@archon/drawing/v1/";

export type DrawingPoint = { x: number; y: number };
export type WallSegment = { id: string; start: DrawingPoint; end: DrawingPoint };
export type ProjectDrawing = { version: 1; projectId: string; walls: WallSegment[]; updatedAt: string };

function storageKey(projectId: string) {
  return `${DRAWING_KEY_PREFIX}${projectId}`;
}

export async function getProjectDrawing(projectId: string): Promise<ProjectDrawing> {
  const raw = await AsyncStorage.getItem(storageKey(projectId));
  if (!raw) {
    return { version: 1, projectId, walls: [], updatedAt: new Date(0).toISOString() };
  }

  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("walls" in parsed) ||
    !Array.isArray(parsed.walls)
  ) {
    throw new Error("بيانات المخطط المحفوظة غير صالحة.");
  }

  return parsed as ProjectDrawing;
}

export async function saveProjectDrawing(
  projectId: string,
  walls: WallSegment[],
): Promise<ProjectDrawing> {
  const drawing: ProjectDrawing = {
    version: 1,
    projectId,
    walls,
    updatedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(storageKey(projectId), JSON.stringify(drawing));
  return drawing;
}

export type DetectedRoom = {
  id: string;
  areaSquareMeters: number;
  perimeterMeters: number;
  points: DrawingPoint[];
};

// Detect simple closed loops. More complex intersections and shared-wall room graphs
// are intentionally left for the next geometry-engine milestone.
export function findClosedRooms(walls: WallSegment[]): DetectedRoom[] {
  const points = new Map<string, DrawingPoint>();
  const adjacency = new Map<string, Set<string>>();
  const edgeSet = new Set<string>();

  const keyOf = (point: DrawingPoint) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  for (const wall of walls) {
    const a = keyOf(wall.start);
    const b = keyOf(wall.end);
    if (a === b) continue;
    points.set(a, wall.start);
    points.set(b, wall.end);
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b);
    adjacency.get(b)!.add(a);
    edgeSet.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }

  const visited = new Set<string>();
  const rooms: DetectedRoom[] = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const component: string[] = [];
    const stack = [start];
    visited.add(start);
    while (stack.length) {
      const current = stack.pop()!;
      component.push(current);
      for (const next of adjacency.get(current) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }

    if (component.length < 3 || component.some((node) => adjacency.get(node)?.size !== 2)) continue;
    const componentEdges = component.reduce((sum, node) => sum + (adjacency.get(node)?.size ?? 0), 0) / 2;
    if (componentEdges !== component.length) continue;

    const orderedKeys: string[] = [component[0]];
    let previous = "";
    let current = component[0];
    let next = [...(adjacency.get(current) ?? [])][0];
    while (next && next !== orderedKeys[0] && orderedKeys.length <= component.length) {
      orderedKeys.push(next);
      const neighbors = [...(adjacency.get(next) ?? [])];
      const following = neighbors.find((candidate) => candidate !== current);
      previous = current;
      current = next;
      next = following ?? "";
      if (current === previous) break;
    }
    if (next !== orderedKeys[0] || orderedKeys.length !== component.length) continue;

    const polygon = orderedKeys.map((key) => points.get(key)!).filter(Boolean);
    let twiceArea = 0;
    let perimeter = 0;
    for (let index = 0; index < polygon.length; index += 1) {
      const a = polygon[index];
      const b = polygon[(index + 1) % polygon.length];
      twiceArea += a.x * b.y - b.x * a.y;
      perimeter += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const area = Math.abs(twiceArea) / 2;
    if (area > 0.01) {
      rooms.push({
        id: `room-${rooms.length + 1}`,
        areaSquareMeters: area,
        perimeterMeters: perimeter,
        points: polygon,
      });
    }
  }
  return rooms;
}
