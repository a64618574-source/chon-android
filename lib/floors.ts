import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "@archon/floors/v1/";
export type ArchonFloor = { id: string; name: string; elevationMeters: number; createdAt: string };
function key(projectId: string) { return `${PREFIX}${projectId}`; }

export async function getProjectFloors(projectId: string): Promise<ArchonFloor[]> {
  const raw = await AsyncStorage.getItem(key(projectId));
  if (!raw) {
    const legacy: ArchonFloor[] = [{ id: "ground", name: "الطابق الأرضي", elevationMeters: 0, createdAt: new Date(0).toISOString() }];
    await AsyncStorage.setItem(key(projectId), JSON.stringify(legacy));
    return legacy;
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("بيانات الطوابق غير صالحة.");
  return parsed as ArchonFloor[];
}
export async function saveProjectFloors(projectId: string, floors: ArchonFloor[]): Promise<void> {
  if (!floors.length) throw new Error("يجب أن يحتوي المشروع على طابق واحد على الأقل.");
  await AsyncStorage.setItem(key(projectId), JSON.stringify(floors));
}
export async function addProjectFloor(projectId: string, name: string, elevationMeters: number): Promise<ArchonFloor[]> {
  const clean = name.trim();
  if (!clean || clean.length > 40) throw new Error("اكتب اسمًا من 1 إلى 40 حرفًا.");
  if (!Number.isFinite(elevationMeters) || elevationMeters < -20 || elevationMeters > 300) throw new Error("منسوب الطابق يجب أن يكون بين -20 و300 متر.");
  const floors = await getProjectFloors(projectId);
  if (floors.some(f => f.name.trim().toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new Error("يوجد طابق بهذا الاسم.");
  const next = [...floors, { id: `floor-${Date.now().toString(36)}`, name: clean, elevationMeters, createdAt: new Date().toISOString() }];
  await saveProjectFloors(projectId, next);
  return next;
}
export async function renameProjectFloor(projectId: string, floorId: string, name: string): Promise<ArchonFloor[]> {
  const clean = name.trim();
  if (!clean || clean.length > 40) throw new Error("اكتب اسمًا من 1 إلى 40 حرفًا.");
  const floors = await getProjectFloors(projectId);
  if (floors.some(f => f.id !== floorId && f.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new Error("يوجد طابق بهذا الاسم.");
  const next = floors.map(f => f.id === floorId ? { ...f, name: clean } : f);
  await saveProjectFloors(projectId, next);
  return next;
}
export async function deleteProjectFloor(projectId: string, floorId: string): Promise<ArchonFloor[]> {
  const floors = await getProjectFloors(projectId);
  if (floors.length <= 1) throw new Error("لا يمكن حذف آخر طابق في المشروع.");
  const next = floors.filter(f => f.id !== floorId);
  await saveProjectFloors(projectId, next);
  return next;
}
