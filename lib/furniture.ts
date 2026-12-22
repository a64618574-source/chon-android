import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "@archon/furniture/v1/";

export type FurnitureCategory = "living" | "bedroom" | "dining" | "kitchen" | "bathroom" | "office" | "storage";
export type FurnitureCatalogItem = {
  type: string;
  name: string;
  category: FurnitureCategory;
  widthMeters: number;
  depthMeters: number;
  color: string;
};

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  { type: "sofa-2", name: "كنبة ثنائية", category: "living", widthMeters: 1.8, depthMeters: 0.85, color: "#8b9bb0" },
  { type: "sofa-3", name: "كنبة ثلاثية", category: "living", widthMeters: 2.2, depthMeters: 0.9, color: "#8b9bb0" },
  { type: "armchair", name: "كرسي مفرد", category: "living", widthMeters: 0.85, depthMeters: 0.85, color: "#9a8068" },
  { type: "coffee-table", name: "طاولة وسط", category: "living", widthMeters: 1.1, depthMeters: 0.6, color: "#b58a55" },
  { type: "tv-unit", name: "وحدة تلفاز", category: "living", widthMeters: 1.6, depthMeters: 0.4, color: "#718096" },
  { type: "single-bed", name: "سرير مفرد", category: "bedroom", widthMeters: 1.0, depthMeters: 2.0, color: "#6c8fa8" },
  { type: "double-bed", name: "سرير مزدوج", category: "bedroom", widthMeters: 1.8, depthMeters: 2.0, color: "#6c8fa8" },
  { type: "wardrobe", name: "خزانة ملابس", category: "storage", widthMeters: 1.5, depthMeters: 0.6, color: "#a17c58" },
  { type: "dining-table-4", name: "طاولة طعام 4", category: "dining", widthMeters: 1.2, depthMeters: 0.8, color: "#b58a55" },
  { type: "dining-table-6", name: "طاولة طعام 6", category: "dining", widthMeters: 1.8, depthMeters: 0.9, color: "#b58a55" },
  { type: "kitchen-counter", name: "خزانة مطبخ", category: "kitchen", widthMeters: 1.2, depthMeters: 0.6, color: "#718b83" },
  { type: "fridge", name: "ثلاجة", category: "kitchen", widthMeters: 0.7, depthMeters: 0.7, color: "#aab7c4" },
  { type: "toilet", name: "مرحاض", category: "bathroom", widthMeters: 0.4, depthMeters: 0.7, color: "#aab7c4" },
  { type: "bath", name: "حوض استحمام", category: "bathroom", widthMeters: 1.7, depthMeters: 0.75, color: "#7fa9bd" },
  { type: "desk", name: "مكتب", category: "office", widthMeters: 1.4, depthMeters: 0.7, color: "#b58a55" },
  { type: "office-chair", name: "كرسي مكتب", category: "office", widthMeters: 0.65, depthMeters: 0.65, color: "#718096" },
];

export type FurnitureElement = {
  id: string;
  type: string;
  name: string;
  x: number;
  y: number;
  widthMeters: number;
  depthMeters: number;
  rotationDegrees: number;
  color: string;
  createdAt: string;
};

function storageKey(projectId: string, floorId: string) {
  return `${PREFIX}${projectId}/${floorId}`;
}

export async function getProjectFurniture(projectId: string, floorId = "ground"): Promise<FurnitureElement[]> {
  const raw = await AsyncStorage.getItem(storageKey(projectId, floorId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("بيانات الأثاث المحفوظة غير صالحة.");
  return parsed.filter((item): item is FurnitureElement =>
    !!item && typeof item === "object" &&
    typeof item.id === "string" && typeof item.type === "string" &&
    typeof item.name === "string" && Number.isFinite(item.x) && Number.isFinite(item.y) &&
    Number.isFinite(item.widthMeters) && Number.isFinite(item.depthMeters) &&
    Number.isFinite(item.rotationDegrees) && typeof item.color === "string",
  );
}

export async function saveProjectFurniture(projectId: string, floorId: string, items: FurnitureElement[]): Promise<void> {
  if (items.some(item => !Number.isFinite(item.x) || !Number.isFinite(item.y) ||
    !Number.isFinite(item.widthMeters) || item.widthMeters < 0.1 || item.widthMeters > 20 ||
    !Number.isFinite(item.depthMeters) || item.depthMeters < 0.1 || item.depthMeters > 20 ||
    !Number.isFinite(item.rotationDegrees))) {
    throw new Error("أبعاد أو مواضع عناصر الأثاث غير صالحة.");
  }
  await AsyncStorage.setItem(storageKey(projectId, floorId), JSON.stringify(items));
}
