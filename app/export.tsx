import React, { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Share, Text, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getProjectDrawing } from "@/lib/drawings";
import { getProjectOpenings } from "@/lib/openings";
import { getProjectFurniture } from "@/lib/furniture";
import { getProjectDimensions } from "@/lib/dimensions";
import { buildPlanDxf } from "@/lib/dxf";

export default function ExportScreen() {
  const { projectId, floorId } = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const activeFloorId = typeof floorId === "string" ? floorId : "ground";
  const [dxf, setDxf] = useState("");
  const [counts, setCounts] = useState({ walls: 0, openings: 0, furniture: 0, dimensions: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        if (!activeProjectId) throw new Error("لم يتم تحديد المشروع.");
        const [drawing, openings, furniture, dimensions] = await Promise.all([
          getProjectDrawing(activeProjectId, activeFloorId),
          getProjectOpenings(activeProjectId, activeFloorId),
          getProjectFurniture(activeProjectId, activeFloorId),
          getProjectDimensions(activeProjectId, activeFloorId),
        ]);
        const output = buildPlanDxf({
          walls: drawing.walls,
          openings,
          furniture,
          dimensions,
          drawingName: `ARCHON_${activeFloorId}`,
        });
        if (!alive) return;
        setDxf(output);
        setCounts({ walls: drawing.walls.length, openings: openings.length, furniture: furniture.length, dimensions: dimensions.length });
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "تعذّر تجهيز التصدير.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, [activeProjectId, activeFloorId]);

  const shareDxf = async () => {
    if (!dxf) return;
    try {
      await Share.share({
        title: "ARCHON DXF",
        message: dxf,
      });
    } catch {
      setError("تعذّرت مشاركة بيانات DXF.");
    }
  };

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-4">
      <View className="mb-5 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Ionicons name="arrow-forward" size={20} color="#eef2f7" />
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[3px] text-[#35d0e6]">ARCHON • EXPORT</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">تصدير المخطط</Text>
        </View>
        <Ionicons name="share-social-outline" size={22} color="#35d0e6" />
      </View>
      {error ? <Text className="mb-3 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-xs text-[#f59e72]">{error}</Text> : null}
      <View className="rounded-2xl border border-[#243448] bg-[#111a25] p-4">
        <Text className="mb-1 text-base font-bold text-[#eef2f7]">ملف تبادل CAD • DXF 2000</Text>
        <Text className="mb-4 text-xs leading-5 text-[#8b9bb0]">يحوّل عناصر الطابق إلى كيانات CAD على طبقات منفصلة وبوحدة المتر.</Text>
        {[
          ["الجدران", counts.walls],
          ["الأبواب والنوافذ", counts.openings],
          ["الأثاث", counts.furniture],
          ["الأبعاد اليدوية", counts.dimensions],
        ].map(([label, value]) => (
          <View key={label} className="mb-2 flex-row items-center justify-between border-b border-[#243448] pb-2">
            <Text className="text-sm text-[#b8c4d4]">{label}</Text>
            <Text className="text-sm font-bold text-[#eef2f7]">{value}</Text>
          </View>
        ))}
        <Pressable onPress={shareDxf} disabled={loading || !dxf} className="mt-3 flex-row items-center justify-center gap-2 rounded-xl bg-[#35d0e6] p-4 disabled:opacity-40">
          <Ionicons name="share-outline" size={18} color="#08121a" />
          <Text className="font-bold text-[#08121a]">{loading ? "جارٍ تجهيز DXF..." : "مشاركة بيانات DXF"}</Text>
        </Pressable>
      </View>
      <View className="mt-4 rounded-xl border border-[#e8b04b44] bg-[#e8b04b12] p-3">
        <Text className="text-xs leading-5 text-[#e8c98e]">ملاحظة: هذه النسخة تشارك نص DXF عبر قائمة المشاركة في الهاتف، وليست بعد ملفًا مرفقًا بامتداد .dxf. لا تشمل حاليًا إخراج PDF أو استيراد DXF، وقد تحتاج بعض برامج CAD إلى ضبط الوحدات أو مراجعة العناصر بعد الفتح.</Text>
      </View>
    </View>
  );
}
