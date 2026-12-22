import AsyncStorage from "@react-native-async-storage/async-storage";

const DRAWING_KEY_PREFIX = "@archon/drawing/v1/";
export type DrawingPoint = { x: number; y: number };
export type WallSegment = { id: string; start: DrawingPoint; end: DrawingPoint };
export type ProjectDrawing = { version: 1; projectId: string; floorId?: string; walls: WallSegment[]; updatedAt: string };
function storageKey(projectId: string, floorId = "ground") {
  return floorId === "ground" ? `${DRAWING_KEY_PREFIX}${projectId}` : `${DRAWING_KEY_PREFIX}${projectId}/${floorId}`;
}
export async function getProjectDrawing(projectId: string, floorId = "ground"): Promise<ProjectDrawing> {
  const raw = await AsyncStorage.getItem(storageKey(projectId, floorId));
  if (!raw) return { version: 1, projectId, floorId, walls: [], updatedAt: new Date(0).toISOString() };
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || !("walls" in parsed) || !Array.isArray(parsed.walls)) {
    throw new Error("بيانات المخطط المحفوظة غير صالحة.");
  }
  return parsed as ProjectDrawing;
}
export async function saveProjectDrawing(projectId: string, walls: WallSegment[], floorId = "ground"): Promise<ProjectDrawing> {
  const drawing: ProjectDrawing = { version: 1, projectId, floorId, walls, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(storageKey(projectId, floorId), JSON.stringify(drawing));
  return drawing;
}
export type DetectedRoom = { id: string; areaSquareMeters: number; perimeterMeters: number; points: DrawingPoint[] };
export function findClosedRooms(walls: WallSegment[]): DetectedRoom[] {
  const points = new Map<string, DrawingPoint>();
  const adjacency = new Map<string, Set<string>>();
  const keyOf = (point: DrawingPoint) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  for (const wall of walls) {
    const a = keyOf(wall.start); const b = keyOf(wall.end);
    if (a === b) continue;
    points.set(a, wall.start); points.set(b, wall.end);
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b); adjacency.get(b)!.add(a);
  }
  const visited = new Set<string>(); const rooms: DetectedRoom[] = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const component: string[] = []; const stack = [start]; visited.add(start);
    while (stack.length) {
      const current = stack.pop()!; component.push(current);
      for (const next of adjacency.get(current) ?? []) if (!visited.has(next)) { visited.add(next); stack.push(next); }
    }
    if (component.length < 3 || component.some(node => adjacency.get(node)?.size !== 2)) continue;
    const edges = component.reduce((sum, node) => sum + (adjacency.get(node)?.size ?? 0), 0) / 2;
    if (edges !== component.length) continue;
    const ordered: string[] = [component[0]]; let current = component[0]; let next = [...(adjacency.get(current) ?? [])][0];
    while (next && next !== ordered[0] && ordered.length <= component.length) {
      ordered.push(next); const following = [...(adjacency.get(next) ?? [])].find(candidate => candidate !== current);
      current = next; next = following ?? "";
    }
    if (next !== ordered[0] || ordered.length !== component.length) continue;
    const polygon = ordered.map(key => points.get(key)!).filter(Boolean);
    let twiceArea = 0; let perimeter = 0;
    for (let i = 0; i < polygon.length; i += 1) {
      const a = polygon[i]; const b = polygon[(i + 1) % polygon.length];
      twiceArea += a.x * b.y - b.x * a.y; perimeter += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const area = Math.abs(twiceArea) / 2;
    if (area > 0.01) rooms.push({ id: `room-${component.slice().sort().join("|")}`, areaSquareMeters: area, perimeterMeters: perimeter, points: polygon });
  }
  return rooms;
}
