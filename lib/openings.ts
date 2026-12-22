import AsyncStorage from "@react-native-async-storage/async-storage";

const OPENINGS_KEY_PREFIX = "@archon/openings/v1/";

export type OpeningKind = "door" | "window";
export type WallOpening = {
  id: string;
  wallId: string;
  kind: OpeningKind;
  offsetMeters: number;
  widthMeters: number;
  heightMeters: number;
  sillHeightMeters: number;
  createdAt: string;
};

function storageKey(projectId: string) {
  return `${OPENINGS_KEY_PREFIX}${projectId}`;
}

export async function getProjectOpenings(projectId: string): Promise<WallOpening[]> {
  const raw = await AsyncStorage.getItem(storageKey(projectId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("بيانات الفتحات المحفوظة غير صالحة.");
  return parsed as WallOpening[];
}

export async function saveProjectOpenings(projectId: string, openings: WallOpening[]): Promise<void> {
  await AsyncStorage.setItem(storageKey(projectId), JSON.stringify(openings));
}

export function openingArea(opening: WallOpening): number {
  return opening.widthMeters * opening.heightMeters;
}

export function totalOpeningArea(openings: WallOpening[]): number {
  return openings.reduce((sum, opening) => sum + openingArea(opening), 0);
}
