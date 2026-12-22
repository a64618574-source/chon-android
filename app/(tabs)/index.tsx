import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { ActionButton, BrandHeader, COLORS, FeatureCard, Page, SectionTitle } from "@/components/archon-ui";
import { getProjects } from "@/lib/projects";

export default function HomeScreen() {
  const [projectCount, setProjectCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getProjects()
        .then((projects) => {
          if (active) setProjectCount(projects.length);
        })
        .catch(() => {
          if (active) setProjectCount(null);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <Page>
      <BrandHeader title="من الفكرة إلى البناء" subtitle="مساحة العمل الهندسية المتصلة" />

      <View className="mb-5 rounded-[28px] border border-[#e8b04b44] bg-[#14233a] p-5">
        <View className="mb-4 flex-row items-center gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-[#e8b04b22]"><Ionicons name="construct-outline" size={25} color={COLORS.gold} /></View>
          <View className="flex-1"><Text className="text-xs font-bold text-[#e8b04b]">مساحة العمل الهندسية</Text><Text className="mt-1 text-xl font-bold text-[#eef2f7]">مشاريعك في مكان واحد.</Text></View>
        </View>
        <Text className="mb-4 text-sm leading-6 text-[#b8c4d4]">صمّم مخططك، راجعه، حوّله إلى نموذج ثلاثي الأبعاد واستخرج الكميات من مشروع واحد.</Text>
        <ActionButton icon="add" onPress={() => router.push("/projects")}>إنشاء مشروع جديد</ActionButton>
      </View>

      <SectionTitle action="عرض الكل" onAction={() => router.push("/projects")}>الوصول السريع</SectionTitle>
      <View className="mb-6 flex-row gap-3"><FeatureCard icon="grid-outline" title="مخطط 2D" description="جدران، غرف، أبواب وقياسات" onPress={() => router.push("/studio?mode=2d")} /><FeatureCard icon="cube-outline" title="3D / BIM" description="نموذج متصل بالطوابق" onPress={() => router.push("/studio?mode=3d")} /></View>
      <View className="mb-6 flex-row gap-3"><FeatureCard icon="scan-outline" title="AR Preview" description="عاين التصميم عبر الكاميرا" accent={COLORS.gold} onPress={() => router.push("/ar")} /><FeatureCard icon="sparkles-outline" title="ARCHON AI" description="اقتراحات وتحليل أولي" accent={COLORS.orange} onPress={() => router.push("/assistant")} /></View>

      <SectionTitle>حالة المشروع</SectionTitle>
      <View className="mb-5 flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4"><Text className="text-xs text-[#8b9bb0]">المشاريع</Text><Text className="mt-2 text-2xl font-bold text-[#eef2f7]">{projectCount === null ? "—" : String(projectCount).padStart(2, "0")}</Text><Text className="mt-1 text-xs text-[#59c58a]">محفوظة على الجهاز</Text></View>
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4"><Text className="text-xs text-[#8b9bb0]">المزامنة</Text><Text className="mt-2 text-2xl font-bold text-[#eef2f7]">محلي</Text><Text className="mt-1 text-xs text-[#e8b04b]">المزامنة السحابية لاحقًا</Text></View>
      </View>

      <Pressable className="flex-row items-center gap-3 rounded-2xl border border-[#243448] bg-[#111a25] p-4" onPress={() => router.push("/quantities")}>
        <View className="h-11 w-11 items-center justify-center rounded-2xl bg-[#35d0e622]"><Ionicons name="calculator-outline" size={22} color={COLORS.cyan} /></View>
        <View className="flex-1"><Text className="font-bold text-[#eef2f7]">الكميات والتكاليف</Text><Text className="mt-1 text-xs text-[#8b9bb0]">استخرج BOQ من النموذج مع تنبيه أن النتائج تقديرية</Text></View><Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
      </Pressable>
    </Page>
  );
}
