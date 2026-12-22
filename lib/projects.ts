import AsyncStorage from "@react-native-async-storage/async-storage";

const PROJECTS_STORAGE_KEY = "@archon/projects/v1";

export type ArchonProject = {
  id: string;
  name: string;
  discipline: string;
  status: "draft" | "in-progress";
  createdAt: string;
  updatedAt: string;
};

export async function getProjects(): Promise<ArchonProject[]> {
  const raw = await AsyncStorage.getItem(PROJECTS_STORAGE_KEY);
  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("بيانات المشاريع المحفوظة غير صالحة.");
  }
  return parsed as ArchonProject[];
}

export async function createProject(name: string): Promise<ArchonProject[]> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("اكتب اسم المشروع أولًا.");

  const projects = await getProjects();
  const now = new Date().toISOString();
  const project: ArchonProject = {
    id: `project-${Date.now().toString(36)}`,
    name: cleanName,
    discipline: "عمارة",
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };

  const nextProjects = [project, ...projects];
  await AsyncStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(nextProjects));
  return nextProjects;
}
