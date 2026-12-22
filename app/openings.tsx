import { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { COLORS } from "@/components/archon-ui";
import { getProjects, type ArchonProject } from "@/lib/projects";
import { getProjectDrawing, type WallSegment } from "@/lib/drawings";
import {
  getProjectOpenings,
  saveProjectOpenings,
  type OpeningKind,
  type WallOpening,
} from "@/lib/openings";

function lengthOf(wall: WallSegment) {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

function numberValue(value: string) {
  return Number(value.replace(",", "."));
}

export default function OpeningsScreen() {
  const { projectId, floorId } = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const activeFloorId = typeof floorId === "string" ? floorId : "ground";
  const [project, setProject] = useState<ArchonProject | null>(null);
  const [walls, setWalls] = useState<WallSegment[]>([]);
  const [openings, setOpenings] = useState<WallOpening[]>([]);
  const [selectedWallId, setSelectedWallId] = useState("");
  const [kind, setKind] = useState<OpeningKind>("door");
  const [width, setWidth] = useState("0.90");
  const [height, setHeight] = useState("2.10");
  const [offset, setOffset] = useState("0.50");
  const [sill, setSill] = useState("0");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!activeProjectId) {
        setError("افتح هذه الصفحة من داخل مشروع محفوظ.");
        setLoading(false);
        return;
      }
      try {
        const [projects, drawing, savedOpenings] = await Promise.all([
          getProjects(),
          getProjectDrawing(activeProjectId, activeFloorId),
          getProjectOpenings(activeProjectId, activeFloorId),
        ]);
        if (!active) return;
        setProject(projects.find((item) => item.id === activeProjectId) ?? null);
        setWalls(drawing.walls);
        setOpenings(savedOpenings);
        setSelectedWallId(drawing.walls[0]?.id ?? "");
      } catch {
        if (active) setError("تعذّر تحميل بيانات المشروع والفتحات.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [activeProjectId, activeFloorId]);

  const selectedWall = walls.find((wall) => wall.id === selectedWallId) ?? null;
  const selectedWallLength = selectedWall ? lengthOf(selectedWall) : 0;
  const wallOpenings = useMemo(
    () => openings.filter((opening) => opening.wallId === selectedWallId),
    [openings, selectedWallId],
  );

  const changeKind = (nextKind: OpeningKind) => {
    setKind(nextKind);
    if (nextKind === "door") {
      setWidth("0.90");
      setHeight("2.10");
      setSill("0");
    } else {
      setWidth("1.20");
      setHeight("1.00");
      setSill("0.90");
    }
  };

  const addOpening = async () => {
    if (!selectedWall || saving) return;
    const parsedWidth = numberValue(width);
    const parsedHeight = numberValue(height);
    const parsedOffset = numberValue(offset);
    const parsedSill = numberValue(sill);
    if (![parsedWidth, parsedHeight, parsedOffset, parsedSill].every(Number.isFinite)
      || parsedWidth <= 0 || parsedHeight <= 0 || parsedOffset < 0 || parsedSill < 0
      || parsedWidth > 6 || parsedHeight > 5 || parsedSill > 3) {
      setError("تحقق من الأبعاد: العرض والارتفاع أكبر من صفر، والإزاحة وارتفاع جلسة النافذة لا يقلان عن صفر.");
      return;
    }
    if (parsedOffset + parsedWidth > selectedWallLength + 0.0001) {
      setError("الفتحة لا تتسع داخل الجدار المحدد. قلّل العرض أو غيّر الإزاحة.");
      return;
    }
    const requestedEnd = parsedOffset + parsedWidth;
    const overlaps = openings.some((opening) => opening.wallId === selectedWall.id
      && parsedOffset < opening.offsetMeters + opening.widthMeters - 0.001
      && requestedEnd > opening.offsetMeters + 0.001);
    if (overlaps) {
      setError("هذه الفتحة تتداخل مع فتحة أخرى على الجدار نفسه. غيّر الإزاحة أو العرض.");
      return;
    }
    const next: WallOpening = {
      id: `opening-${Date.now().toString(36)}-${openings.length}`,
      wallId: selectedWall.id,
      kind,
      offsetMeters: parsedOffset,
      widthMeters: parsedWidth,
      heightMeters: parsedHeight,
      sillHeightMeters: kind === "window" ? parsedSill : 0,
      createdAt: new Date().toISOString(),
    };
    const updated = [...openings, next];
    setSaving(true);
    try {
      await saveProjectOpenings(activeProjectId, updated, activeFloorId);
      setOpenings(updated);
      setError("");
      setNotice(kind === "door" ? "تمت إضافة الباب وحفظه." : "تمت إضافة النافذة وحفظها.");
    } catch {
      setError("تعذّر حفظ الفتحة على الجهاز.");
    } finally {
      setSaving(false);
    }
  };

  const removeOpening = async (openingId: string) => {
    if (saving) return;
    const updated = openings.filter((opening) => opening.id !== openingId);
    setSaving(true);
    try {
      await saveProjectOpenings(activeProjectId, updated, activeFloorId);
      setOpenings(updated);
      setError("");
      setNotice("تم حذف الفتحة.");
    } catch {
      setError("تعذّر حذف الفتحة من التخزين.");
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, value: string, onChangeText: (value: string) => void) => (
    <View className="mb-3 flex-1">
      <Text className="mb-2 text-xs font-bold text-[#b8c4d4]">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        placeholderTextColor="#718096"
        className="rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]"
      />
    </View>
  );

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-3">
      <View className="mb-4 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Text className="text-lg text-[#eef2f7]">‹</Text>
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[2px] text-[#e8b04b]">ARCHON • OPENINGS</Text>
          <Text numberOfLines={1} className="mt-1 text-lg font-bold text-[#eef2f7]">الأبواب والنوافذ</Text>
        </View>
        <View className="h-10 w-10 items-center justify-center rounded-xl border border-[#e8b04b55] bg-[#e8b04b18]">
          <Text className="font-bold text-[#e8b04b]">A</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="mb-4 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">المشروع الحالي</Text>
          <Text className="mt-1 text-base font-bold text-[#eef2f7]">{project?.name ?? "جارٍ تحميل المشروع..."}</Text>
          <Text className="mt-2 text-xs leading-5 text-[#8b9bb0]">أضف الفتحات إلى جدار موجود. تُحفظ أبعاد كل فتحة وموقعها على الجدار بشكل مستقل.</Text>
        </View>

        {loading ? <Text className="mb-3 text-sm text-[#8b9bb0]">جارٍ تحميل البيانات...</Text> : null}
        {!loading && walls.length === 0 ? (
          <View className="mb-4 rounded-2xl border border-dashed border-[#34465d] p-4">
            <Text className="text-sm leading-6 text-[#b8c4d4]">لا توجد جدران في هذا المشروع بعد. ارسم جدارًا في محرر 2D أولًا، ثم أضف الأبواب والنوافذ.</Text>
            <Pressable onPress={() => router.push({ pathname: "/studio", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="mt-3 rounded-xl bg-[#e8b04b] p-3">
              <Text className="text-center text-xs font-bold text-[#101722]">فتح محرر 2D</Text>
            </Pressable>
          </View>
        ) : null}

        {walls.length > 0 ? (
          <>
            <Text className="mb-2 text-sm font-bold text-[#eef2f7]">1. اختر الجدار</Text>
            {walls.map((wall, index) => (
              <Pressable key={wall.id} onPress={() => setSelectedWallId(wall.id)} className={`mb-2 flex-row items-center justify-between rounded-xl border p-3 ${selectedWallId === wall.id ? "border-[#e8b04b] bg-[#e8b04b18]" : "border-[#34465d] bg-[#111a25]"}`}>
                <Text className="text-xs font-bold text-[#eef2f7]">جدار {index + 1}</Text>
                <Text className="text-xs text-[#b8c4d4]">{lengthOf(wall).toFixed(2)} م</Text>
              </Pressable>
            ))}

            <Text className="mb-2 mt-4 text-sm font-bold text-[#eef2f7]">2. نوع الفتحة</Text>
            <View className="mb-4 flex-row gap-2">
              {(["door", "window"] as OpeningKind[]).map((item) => (
                <Pressable key={item} onPress={() => changeKind(item)} className={`flex-1 rounded-xl border p-3 ${kind === item ? "border-[#e8b04b] bg-[#e8b04b18]" : "border-[#34465d] bg-[#111a25]"}`}>
                  <Text className="text-center text-sm font-bold text-[#eef2f7]">{item === "door" ? "باب" : "نافذة"}</Text>
                </Pressable>
              ))}
            </View>

            <View className="mb-4 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
              <Text className="mb-3 text-sm font-bold text-[#eef2f7]">3. الأبعاد والموقع (بالمتر)</Text>
              <View className="flex-row gap-3">
                {field("العرض", width, setWidth)}
                {field("الارتفاع", height, setHeight)}
              </View>
              <View className="flex-row gap-3">
                {field("الإزاحة من بداية الجدار", offset, setOffset)}
                {kind === "window" ? field("ارتفاع جلسة النافذة", sill, setSill) : <View className="flex-1" />}
              </View>
              <Text className="mb-3 text-[10px] leading-4 text-[#8b9bb0]">طول الجدار المحدد: {selectedWallLength.toFixed(2)} م. يجب أن تقع الفتحة بالكامل ضمن طول الجدار.</Text>
              <Pressable onPress={addOpening} disabled={saving || !selectedWall} className="rounded-xl bg-[#e8b04b] p-3 disabled:opacity-50">
                <Text className="text-center text-sm font-bold text-[#101722]">{saving ? "جارٍ الحفظ..." : "إضافة الفتحة وحفظها"}</Text>
              </Pressable>
            </View>

            <Text className="mb-2 text-sm font-bold text-[#eef2f7]">الفتحات على الجدار المحدد ({wallOpenings.length})</Text>
            {wallOpenings.length === 0 ? (
              <Text className="mb-4 rounded-xl border border-dashed border-[#34465d] p-3 text-center text-xs text-[#8b9bb0]">لا توجد فتحات مضافة لهذا الجدار.</Text>
            ) : wallOpenings.map((opening) => (
              <View key={opening.id} className="mb-2 flex-row items-center justify-between rounded-xl border border-[#243448] bg-[#111a25] p-3">
                <View className="flex-1">
                  <Text className="text-sm font-bold text-[#eef2f7]">{opening.kind === "door" ? "باب" : "نافذة"} • {opening.widthMeters.toFixed(2)} × {opening.heightMeters.toFixed(2)} م</Text>
                  <Text className="mt-1 text-[10px] text-[#8b9bb0]">الإزاحة {opening.offsetMeters.toFixed(2)} م{opening.kind === "window" ? ` • الجلسة ${opening.sillHeightMeters.toFixed(2)} م` : ""}</Text>
                </View>
                <Pressable onPress={() => removeOpening(opening.id)} disabled={saving} className="rounded-lg border border-[#f59e7244] px-3 py-2">
                  <Text className="text-xs font-bold text-[#f59e72]">حذف</Text>
                </Pressable>
              </View>
            ))}
          </>
        ) : null}

        {error ? <Text className="mb-3 rounded-xl border border-[#f59e7244] bg-[#f59e7210] p-3 text-xs leading-5 text-[#f59e72]">{error}</Text> : null}
        {notice ? <Text className="mb-3 rounded-xl border border-[#35d0e633] bg-[#10202a] p-3 text-xs text-[#9ecbd2]">{notice}</Text> : null}
        <Text className="mt-2 text-[10px] leading-4 text-[#8b9bb0]">ملاحظة: هذه الفتحات محفوظة كبيانات هندسية أولية، ويجب التحقق من مواقعها وأبعادها على المخطط قبل التنفيذ.</Text>
      </ScrollView>
    </View>
  );
}
