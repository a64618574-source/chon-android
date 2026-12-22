import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY_PREFIX = "@archon/systems/v1/";

export type UtilitySystem = "electrical" | "plumbing";
export type SystemElementKind =
  | "light" | "outlet" | "switch" | "distribution-board"
  | "sink" | "toilet" | "shower" | "floor-drain" | "water-heater";

export type PlanSystemElement = {
  id: string;
  system: UtilitySystem;
  kind: SystemElementKind;
  x: number;
  y: number;
  rotationDegrees: number;
  label: string;
  createdAt: string;
};

const ELECTRICAL_KINDS: SystemElementKind[] = ["light", "outlet", "switch", "distribution-board"];
const PLUMBING_KINDS: SystemElementKind[] = ["sink", "toilet", "shower", "floor-drain", "water-heater"];

export function systemForKind(kind: SystemElementKind): UtilitySystem {
  if (ELECTRICAL_KINDS.includes(kind)) return "electrical";
  if (PLUMBING_KINDS.includes(kind)) return "plumbing";
  throw new Error("نوع العنصر غير معروف.");
}

export function validateSystemElement(element: Omit<PlanSystemElement, "id" | "createdAt">): string | null {
  if (systemForKind(element.kind) !== element.system) return "نوع العنصر لا يتوافق مع النظام المحدد.";
  if (!Number.isFinite(element.x) || !Number.isFinite(element.y) || Math.abs(element.x) > 1000 || Math.abs(element.y) > 1000) {
    return "إحداثيات العنصر يجب أن تكون أرقامًا بين -1000 و1000 متر.";
  }
  if (!Number.isFinite(element.rotationDegrees) || element.rotationDegrees < 0 || element.rotationDegrees >= 360) {
    return "زاوية الدوران يجب أن تكون بين 0 و359 درجة.";
  }
  if (element.label.trim().length > 40) return "اسم العنصر يجب ألا يتجاوز 40 حرفًا.";
  return null;
}

function storageKey(projectId: string, floorId = "ground") {
  return floorId === "ground" ? `${KEY_PREFIX}${projectId}` : `${KEY_PREFIX}${projectId}/${floorId}`;
}

export async function getProjectSystems(projectId: string, floorId = "ground"): Promise<PlanSystemElement[]> {
  const raw = await AsyncStorage.getItem(storageKey(projectId, floorId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("بيانات أنظمة المبنى المحفوظة غير صالحة.");
  return parsed as PlanSystemElement[];
}

export async function saveProjectSystems(projectId: string, elements: PlanSystemElement[], floorId = "ground"): Promise<void> {
  if (!projectId.trim()) throw new Error("لم يتم تحديد المشروع.");
  for (const item of elements) {
    const issue = validateSystemElement(item);
    if (issue) throw new Error(issue);
    if (!item.id || !item.createdAt) throw new Error("بيانات أحد عناصر الأنظمة غير مكتملة.");
  }
  await AsyncStorage.setItem(storageKey(projectId, floorId), JSON.stringify(elements));
}

export async function addProjectSystemElement(
  projectId: string,
  floorId: string,
  element: Omit<PlanSystemElement, "id" | "createdAt">,
): Promise<PlanSystemElement[]> {
  const issue = validateSystemElement(element);
  if (issue) throw new Error(issue);
  const current = await getProjectSystems(projectId, floorId);
  const next: PlanSystemElement[] = [
    ...current,
    { ...element, id: `system-${Date.now().toString(36)}-${current.length}`, createdAt: new Date().toISOString() },
  ];
  await saveProjectSystems(projectId, next, floorId);
  return next;
}

export async function removeProjectSystemElement(projectId: string, floorId: string, id: string): Promise<PlanSystemElement[]> {
  const current = await getProjectSystems(projectId, floorId);
  const next = current.filter(item => item.id !== id);
  await saveProjectSystems(projectId, next, floorId);
  return next;
}

export function countSystemElements(elements: PlanSystemElement[], system: UtilitySystem): number {
  return elements.filter(item => item.system === system).length;
}
