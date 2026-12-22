import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, TextInput, View } from "react-native";

import { BrandHeader, COLORS, Page, SectionTitle } from "@/components/archon-ui";
import { createProject, getProjects, type ArchonProject } from "@/lib/projects";

export default function ProjectsScreen() {
  const [projects, setProjects] = useState<ArchonProject[]>([]);
  const [projectName, setProjectName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const refreshProjects = useCallback(async () => {
    try {
      const savedProjects = await getProjects();
      setProjects(savedProjects);
      setError("");
    } catch {
      setError("تعذّر قراءة المشاريع المحفوظة. لم نحذف أي بيانات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshProjects();
    }, [refreshProjects]),
  );

  const handleCreateProject = async () => {
    if (!projectName.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const updatedProjects = await createProject(projectName);
      const createdProject = updatedProjects[0];
      setProjects(updatedProjects);
      setProjectName("");
      router.push({ pathname: "/studio", params: { mode: "2d", projectId: createdProject.id } });
    } catch {
      setError("لم نتمكن من حفظ المشروع. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page>
      <BrandHeader title="مشاريعي" subtitle="مشاريعك محفوظة على هذا الجهاز" />

      <View className="mb-6 rounded-3xl border border-[#e8b04b55] bg-[#14233a] p-5">
        <View className="mb-3 flex-row items-center gap-2">
          <Ionicons name="add-circle-outline" size={22} color={COLORS.gold} />
          <Text className="text-base font-bold text-[#eef2f7]">إنشاء مشروع جديد</Text>
        </View>
        <TextInput
          value={projectName}
          onChangeText={setProjectName}
          placeholder="مثال: تصميم فيلا سكنية"
          placeholderTextColor="#718096"
          returnKeyType="done"
          onSubmitEditing={() => void handleCreateProject()}
          className="mb-3 rounded-2xl border border-[#34465d] bg-[#0b1420] px-4 py-4 text-right text-[#eef2f7]"
          textAlign="right"
          maxLength={60}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !projectName.trim() || saving }}
          disabled={!projectName.trim() || saving}
          className={`min-h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-[#e8b04b] p-3 ${!projectName.trim() || saving ? "opacity-50" : ""}`}
          onPress={() => void handleCreateProject()}
        >
          <Ionicons name="save-outline" size={19} color="#1c1303" />
          <Text className="font-bold text-[#1c1303]">{saving ? "جارٍ الحفظ..." : "حفظ المشروع"}</Text>
        </Pressable>
      </View>

      <SectionTitle>المشاريع المحفوظة ({projects.length})</SectionTitle>
      {error ? (
        <Text className="mb-3 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-sm leading-6 text-[#f59e72]">{error}</Text>
      ) : null}
      {loading ? (
        <Text className="py-6 text-center text-sm text-[#8b9bb0]">جارٍ تحميل المشاريع...</Text>
      ) : projects.length === 0 ? (
        <View className="items-center rounded-3xl border border-dashed border-[#34465d] bg-[#111a25] px-5 py-8">
          <Ionicons name="folder-open-outline" size={32} color={COLORS.muted} />
          <Text className="mt-3 font-bold text-[#eef2f7]">لا توجد مشاريع بعد</Text>
          <Text className="mt-2 text-center text-xs leading-5 text-[#8b9bb0]">أنشئ أول مشروع وسيبقى محفوظًا على جهازك حتى بعد إغلاق التطبيق.</Text>
        </View>
      ) : (
        projects.map((project) => (
          <Pressable
            key={project.id}
            className="mb-3 flex-row items-center gap-3 rounded-2xl border border-[#243448] bg-[#111a25] p-4"
            onPress={() => router.push({ pathname: "/studio", params: { mode: "2d", projectId: project.id } })}
          >
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-[#35d0e622]">
              <Ionicons name="layers-outline" size={23} color={COLORS.cyan} />
            </View>
            <View className="flex-1">
              <Text className="font-bold text-[#eef2f7]">{project.name}</Text>
              <Text className="mt-1 text-xs text-[#8b9bb0]">{project.discipline} • {new Date(project.updatedAt).toLocaleDateString("ar")}</Text>
            </View>
            <Text className="text-xs text-[#e8b04b]">{project.status === "in-progress" ? "قيد العمل" : "مسودة"}</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </Pressable>
        ))
      )}
    </Page>
  );
}
