import { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { COLORS } from "@/components/archon-ui";
import { findClosedRooms, getProjectDrawing } from "@/lib/drawings";
import { getProjectRoomLabels, saveProjectRoomLabels } from "@/lib/room-labels";

export default function RoomsScreen() {
  const { projectId, floorId } = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const activeFloorId = typeof floorId === "string" ? floorId : "ground";
  const [rooms, setRooms] = useState<ReturnType<typeof findClosedRooms>>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [savedLabels, setSavedLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!activeProjectId) {
        setError("افتح إدارة الغرف من داخل مشروع محفوظ.");
        setLoading(false);
        return;
      }
      try {
        const results = await Promise.all([
          getProjectDrawing(activeProjectId, activeFloorId),
          getProjectRoomLabels(activeProjectId, activeFloorId),
        ]);
        if (!active) return;
        setRooms(findClosedRooms(results[0].walls));
        setLabels(results[1]);
        setSavedLabels(results[1]);
      } catch {
        if (active) setError("تعذّر تحميل الغرف المحفوظة. لم نحذف أي بيانات.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [activeProjectId, activeFloorId]);

  const totalArea = useMemo(
    () => rooms.reduce((sum, room) => sum + room.areaSquareMeters, 0),
    [rooms],
  );
  const hasChanges = JSON.stringify(labels) !== JSON.stringify(savedLabels);

  const save = async () => {
    if (!activeProjectId || saving) return;
    const cleaned: Record<string, string> = {};
    Object.entries(labels).forEach(([id, name]) => {
      if (name.trim()) cleaned[id] = name.trim();
    });
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await saveProjectRoomLabels(activeProjectId, cleaned, activeFloorId);
      setLabels(cleaned);
      setSavedLabels(cleaned);
      setNotice("تم حفظ أسماء الغرف على هذا الجهاز.");
    } catch {
      setError("تعذّر حفظ أسماء الغرف. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-3">
      <View className="mb-4 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Text className="text-lg text-[#eef2f7]">‹</Text>
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[2px] text-[#e8b04b]">ARCHON • ROOMS</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">الغرف والمساحات</Text>
        </View>
        <View className="h-10 w-10 items-center justify-center rounded-xl border border-[#35d0e655] bg-[#35d0e611]">
          <Text className="font-bold text-[#35d0e6]">A</Text>
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="mb-4 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">الغرف المكتشفة تلقائيًا</Text>
          <View className="mt-2 flex-row items-end justify-between">
            <View>
              <Text className="text-2xl font-bold text-[#eef2f7]">{rooms.length}</Text>
              <Text className="mt-1 text-xs text-[#8b9bb0]">غرفة مغلقة</Text>
            </View>
            <View className="items-end">
              <Text className="text-2xl font-bold" style={{ color: COLORS.cyan }}>{totalArea.toFixed(2)} م²</Text>
              <Text className="mt-1 text-xs text-[#8b9bb0]">إجمالي المساحة المكتشفة</Text>
            </View>
          </View>
        </View>
        {loading ? <Text className="py-6 text-center text-sm text-[#8b9bb0]">جارٍ تحميل الغرف...</Text> : null}
        {!loading && rooms.length === 0 ? (
          <View className="rounded-2xl border border-dashed border-[#34465d] bg-[#111a25] p-5">
            <Text className="text-center text-sm font-bold text-[#eef2f7]">لم يتم اكتشاف غرف مغلقة</Text>
            <Text className="mt-2 text-center text-xs leading-6 text-[#8b9bb0]">أغلق حدود الغرف بوصل الجدران. محرك الكشف يحلل نقاط التقاطع والجدران المشتركة، ويستخرج المساحات المغلقة تلقائيًا.</Text>
            <Pressable onPress={() => router.push({ pathname: "/studio", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="mt-3 rounded-xl bg-[#e8b04b] p-3">
              <Text className="text-center text-xs font-bold text-[#101722]">العودة إلى محرر 2D</Text>
            </Pressable>
          </View>
        ) : null}
        {rooms.map((room, index) => (
          <View key={room.id} className="mb-3 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-xs font-bold text-[#35d0e6]">غرفة {index + 1}</Text>
              <Text className="text-xs text-[#8b9bb0]">محيط {room.perimeterMeters.toFixed(2)} م</Text>
            </View>
            <TextInput
              value={labels[room.id] ?? ""}
              onChangeText={(value) => setLabels((current) => ({ ...current, [room.id]: value }))}
              placeholder="اسم الغرفة، مثل: غرفة المعيشة"
              placeholderTextColor="#718096"
              maxLength={50}
              className="rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]"
            />
            <View className="mt-3 flex-row items-center justify-between">
              <Text className="text-xs text-[#8b9bb0]">المساحة</Text>
              <Text className="text-base font-bold text-[#e8b04b]">{room.areaSquareMeters.toFixed(2)} م²</Text>
            </View>
          </View>
        ))}
        {error ? <Text className="mb-3 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-xs leading-5 text-[#f59e72]">{error}</Text> : null}
        {notice ? <Text className="mb-3 rounded-xl border border-[#35d0e644] bg-[#35d0e611] p-3 text-xs text-[#35d0e6]">{notice}</Text> : null}
        {rooms.length > 0 ? (
          <Pressable onPress={() => void save()} disabled={!hasChanges || saving} className="rounded-xl bg-[#e8b04b] p-4 disabled:opacity-40">
            <Text className="text-center text-sm font-bold text-[#101722]">{saving ? "جارٍ الحفظ..." : "حفظ أسماء الغرف"}</Text>
          </Pressable>
        ) : null}
        <Text className="mt-4 text-[10px] leading-5 text-[#8b9bb0]">المساحات ناتجة عن هندسة المخطط ثنائي الأبعاد، وهي تقديرية. الغرف التي تشترك بجدران أو تحتوي تقاطعات معقدة قد لا تُكتشف بعد.</Text>
      </ScrollView>
    </View>
  );
}
