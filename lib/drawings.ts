import { findPlanRooms } from "@/lib/room-geometry";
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
  return findPlanRooms(walls);
}
