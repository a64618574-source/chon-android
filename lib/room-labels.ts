import AsyncStorage from "@react-native-async-storage/async-storage";
const ROOM_LABELS_PREFIX = "@archon/room-labels/v1/";
function storageKey(projectId: string, floorId = "ground") {
  return floorId === "ground" ? ROOM_LABELS_PREFIX + projectId : `${ROOM_LABELS_PREFIX}${projectId}/${floorId}`;
}
export async function getProjectRoomLabels(projectId: string, floorId = "ground"): Promise<Record<string, string>> {
  const raw = await AsyncStorage.getItem(storageKey(projectId, floorId));
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("بيانات أسماء الغرف غير صالحة.");
  return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[0] === "string" && typeof entry[1] === "string"));
}
export async function saveProjectRoomLabels(projectId: string, labels: Record<string, string>, floorId = "ground"): Promise<void> {
  await AsyncStorage.setItem(storageKey(projectId, floorId), JSON.stringify(labels));
}
