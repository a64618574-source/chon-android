import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "@archon/layers/v1/";
export type DrawingLayerId = "walls" | "doors" | "windows" | "furniture" | "dimensions" | "grid" | "systems";
export type DrawingLayerSettings = Record<DrawingLayerId, boolean>;
export const DEFAULT_DRAWING_LAYERS: DrawingLayerSettings = {
  walls: true, doors: true, windows: true, furniture: true, dimensions: true, grid: true, systems: true,
};
function key(projectId: string, floorId: string) { return `${PREFIX}${projectId}/${floorId}`; }
export async function getDrawingLayers(projectId: string, floorId: string): Promise<DrawingLayerSettings> {
  const raw = await AsyncStorage.getItem(key(projectId, floorId));
  if (!raw) return { ...DEFAULT_DRAWING_LAYERS };
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") return { ...DEFAULT_DRAWING_LAYERS };
  return { ...DEFAULT_DRAWING_LAYERS, ...(parsed as Partial<DrawingLayerSettings>) };
}
export async function saveDrawingLayers(projectId: string, floorId: string, settings: DrawingLayerSettings): Promise<void> {
  await AsyncStorage.setItem(key(projectId, floorId), JSON.stringify(settings));
}
