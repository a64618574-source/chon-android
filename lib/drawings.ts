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
