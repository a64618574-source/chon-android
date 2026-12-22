import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DrawingPoint } from "@/lib/drawings";

const PREFIX = "@archon/dimensions/v1/";

export type PlanDimension = {
  id: string;
  start: DrawingPoint;
  end: DrawingPoint;
  offsetMeters: number;
  label: string;
  createdAt: string;
};

function key(projectId: string, floorId = "ground") {
  return `${PREFIX}${projectId}/${floorId}`;
}

export async function getProjectDimensions(projectId: string, floorId = "ground"): Promise<PlanDimension[]> {
  const raw = await AsyncStorage.getItem(key(projectId, floorId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("بيانات الأبعاد غير صالحة.");
  return parsed.filter((item): item is PlanDimension =>
    !!item && typeof item === "object" &&
    typeof item.id === "string" &&
    !!item.start && Number.isFinite(item.start.x) && Number.isFinite(item.start.y) &&
    !!item.end && Number.isFinite(item.end.x) && Number.isFinite(item.end.y) &&
    Number.isFinite(item.offsetMeters) && typeof item.label === "string",
  );
}

export async function saveProjectDimensions(projectId: string, floorId: string, dimensions: PlanDimension[]): Promise<void> {
  for (const dimension of dimensions) {
    if (![dimension.start.x, dimension.start.y, dimension.end.x, dimension.end.y, dimension.offsetMeters].every(Number.isFinite) ||
      Math.hypot(dimension.end.x - dimension.start.x, dimension.end.y - dimension.start.y) < 0.01 ||
      dimension.label.length > 40) {
      throw new Error("تعذّر حفظ بُعد هندسي غير صالح.");
    }
  }
  await AsyncStorage.setItem(key(projectId, floorId), JSON.stringify(dimensions));
}
