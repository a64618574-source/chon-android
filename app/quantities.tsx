import { useCallback, useEffect, useMemo, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Pressable, Text, TextInput, View } from "react-native";
import { ActionButton, BrandHeader, COLORS, Page, SectionTitle } from "@/components/archon-ui";
import { getProjects, type ArchonProject } from "@/lib/projects";
import { findClosedRooms, getProjectDrawing, type WallSegment } from "@/lib/drawings";
import { getProjectOpenings, totalOpeningArea, type WallOpening } from "@/lib/openings";
import { getProjectFloors, type ArchonFloor } from "@/lib/floors";
import { getProjectSystems } from "@/lib/systems";
import { calculateBillOfQuantities } from "@/lib/boq";

export default function QuantitiesScreen() {
  const [projects, setProjects] = useState<ArchonProject[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [floors, setFloors] = useState<ArchonFloor[]>([]);
  const [selectedFloorId, setSelectedFloorId] = useState("ground");
  const [wallLength, setWallLength] = useState(0);
  const [wallsForBoq, setWallsForBoq] = useState<WallSegment[]>([]);
  const [openingsForBoq, setOpeningsForBoq] = useState<WallOpening[]>([]);
  const [roomsForBoq, setRoomsForBoq] = useState<{ areaSquareMeters: number; perimeterMeters: number }[]>([]);
  const [openingCount, setOpeningCount] = useState(0);
  const [openingArea, setOpeningArea] = useState(0);
  const [electricalCount, setElectricalCount] = useState(0);
  const [plumbingCount, setPlumbingCount] = useState(0);
  const [wallHeight, setWallHeight] = useState("3");
  const [pricePerSquareMeter, setPricePerSquareMeter] = useState("");
  const [wastePercent, setWastePercent] = useState("5");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getProjects()
      .then(async (items) => {
        if (!active) return;
        setProjects(items);
        setSelectedId(items[0]?.id ?? "");
        if (items[0]?.id) {
          const projectFloors = await getProjectFloors(items[0].id);
          setFloors(projectFloors);
          setSelectedFloorId(projectFloors[0]?.id ?? "ground");
        }
      })
      .catch(() => {
        if (active) setError("تعذّر تحميل المشاريع المحفوظة.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedId) { setFloors([]); return; }
    getProjectFloors(selectedId).then(items => {
      if (!active) return;
      setFloors(items);
      setSelectedFloorId(current => items.some(f => f.id === current) ? current : (items[0]?.id ?? "ground"));
    }).catch(() => { if (active) setError("تعذّر تحميل طوابق المشروع."); });
    return () => { active = false; };
  }, [selectedId]);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!selectedId) {
      setWallLength(0);
      setOpeningCount(0);
      setOpeningArea(0);
      setElectricalCount(0);
      setPlumbingCount(0);
      return;
    }
    Promise.all([getProjectDrawing(selectedId, selectedFloorId), getProjectOpenings(selectedId, selectedFloorId), getProjectSystems(selectedId, selectedFloorId)])
      .then(([drawing, openings, systems]) => {
        if (!active) return;
        setWallsForBoq(drawing.walls);
        setOpeningsForBoq(openings);
        setRoomsForBoq(findClosedRooms(drawing.walls));
        const total = drawing.walls.reduce((sum, wall) => sum + Math.hypot(
          wall.end.x - wall.start.x,
          wall.end.y - wall.start.y,
        ), 0);
        setWallLength(total);
        setOpeningCount(openings.length);
        setOpeningArea(totalOpeningArea(openings));
        setElectricalCount(systems.filter(item => item.system === "electrical").length);
        setPlumbingCount(systems.filter(item => item.system === "plumbing").length);
        setError("");
      })
      .catch(() => {
        if (active) setError("تعذّر قراءة المخطط أو فتحاته للمشروع المحدد.");
      });
    return () => { active = false; };
  }, [selectedId, selectedFloorId]));

  const height = Math.max(0, Number(wallHeight.replace(",", ".")) || 0);
  const rate = Math.max(0, Number(pricePerSquareMeter.replace(",", ".")) || 0);
  const waste = Math.max(0, Math.min(50, Number(wastePercent.replace(",", ".")) || 0));
  const grossWallArea = useMemo(() => wallLength * height, [wallLength, height]);
  const netWallArea = Math.max(0, grossWallArea - openingArea);
  const estimatedCost = netWallArea * rate;
  const boq = useMemo(() => calculateBillOfQuantities({
    walls: wallsForBoq,
    openings: openingsForBoq,
    rooms: roomsForBoq,
    wallHeightMeters: height,
    electricalCount,
    plumbingCount,
  }), [wallsForBoq, openingsForBoq, roomsForBoq, height, waste, electricalCount, plumbingCount]);
  const selectedProject = projects.find((project) => project.id === selectedId);

  return (
    <Page>
      <BrandHeader title="الكميات والتكاليف" subtitle="حصر أولي للجدران مع خصم مساحة الفتحات" />
      <SectionTitle>اختر المشروع</SectionTitle>
      {loading ? <Text className="mb-4 text-sm text-[#8b9bb0]">جارٍ تحميل المشاريع...</Text> : null}
      {!loading && projects.length === 0 ? (
        <View className="mb-4 rounded-2xl border border-dashed border-[#34465d] bg-[#111a25] p-4">
          <Text className="text-sm leading-6 text-[#b8c4d4]">لا توجد مشاريع بعد. أنشئ مشروعًا وارسم جدرانه أولًا ليظهر حصر الكميات هنا.</Text>
        </View>
      ) : (
        <View className="mb-4 flex-row flex-wrap gap-2">
          {projects.map((project) => (
            <Pressable key={project.id} onPress={() => setSelectedId(project.id)} className={`rounded-xl border px-3 py-2 ${selectedId === project.id ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#111a25]"}`}>
              <Text className={`text-xs font-bold ${selectedId === project.id ? "text-[#e8b04b]" : "text-[#eef2f7]"}`}>{project.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {floors.length > 0 ? <View className="mb-4"><SectionTitle>الطابق</SectionTitle><View className="flex-row flex-wrap gap-2">{floors.map(floor => <Pressable key={floor.id} onPress={() => setSelectedFloorId(floor.id)} className={`rounded-xl border px-3 py-2 ${selectedFloorId === floor.id ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#111a25]"}`}><Text className={`text-xs font-bold ${selectedFloorId === floor.id ? "text-[#e8b04b]" : "text-[#eef2f7]"}`}>{floor.name}</Text></Pressable>)}</View></View> : null}
      {error ? <Text className="mb-3 text-xs text-[#f59e72]">{error}</Text> : null}
      <View className="mb-5 rounded-3xl border border-[#243448] bg-[#111a25] p-5">
        <Text className="text-xs text-[#8b9bb0]">إجمالي طول الجدران المرسومة</Text>
        <Text className="mt-1 text-3xl font-bold text-[#eef2f7]">{wallLength.toFixed(2)} م</Text>
        <Text className="mt-1 text-xs text-[#8b9bb0]">{selectedProject?.name ?? "لا يوجد مشروع محدد"}</Text>
        <View className="mt-4 border-t border-[#243448] pt-4">
          <Text className="mb-2 text-sm font-bold text-[#eef2f7]">ارتفاع الجدار (متر)</Text>
          <TextInput value={wallHeight} onChangeText={setWallHeight} keyboardType="decimal-pad" placeholder="3" placeholderTextColor="#718096" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-4 py-3 text-right text-[#eef2f7]" />
          <Text className="mb-2 mt-4 text-sm font-bold text-[#eef2f7]">نسبة الهدر للمواد (%)</Text>
          <TextInput value={wastePercent} onChangeText={setWastePercent} keyboardType="decimal-pad" placeholder="5" placeholderTextColor="#718096" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-4 py-3 text-right text-[#eef2f7]" />
          <Text className="mb-2 mt-4 text-sm font-bold text-[#eef2f7]">سعر المتر المربع (اختياري)</Text>
          <TextInput value={pricePerSquareMeter} onChangeText={setPricePerSquareMeter} keyboardType="decimal-pad" placeholder="أدخل السعر" placeholderTextColor="#718096" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-4 py-3 text-right text-[#eef2f7]" />
        </View>
      </View>
      <SectionTitle>حصر الأنظمة</SectionTitle>
      <View className="mb-3 flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">نقاط الكهرباء</Text>
          <Text className="mt-2 text-xl font-bold text-[#e8b04b]">{electricalCount}</Text>
        </View>
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">نقاط السباكة</Text>
          <Text className="mt-2 text-xl font-bold text-[#35d0e6]">{plumbingCount}</Text>
        </View>
      </View>
      <View className="mb-4">
        <ActionButton icon="git-network-outline" onPress={() => selectedId ? router.push({ pathname: "/systems", params: { projectId: selectedId, floorId: selectedFloorId } }) : router.push("/projects")}>{selectedId ? "إدارة نقاط الكهرباء والسباكة" : "إنشاء مشروع"}</ActionButton>
      </View>
      <SectionTitle>نتائج الحصر الأولي</SectionTitle>
      <View className="mb-3 flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">المساحة الإجمالية</Text>
          <Text className="mt-2 text-xl font-bold text-[#eef2f7]">{grossWallArea.toFixed(2)} م²</Text>
        </View>
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">مساحة الفتحات ({openingCount})</Text>
          <Text className="mt-2 text-xl font-bold text-[#f0b58f]">{openingArea.toFixed(2)} م²</Text>
        </View>
      </View>
      <View className="mb-3 flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">المساحة الصافية التقديرية</Text>
          <Text className="mt-2 text-xl font-bold text-[#eef2f7]">{netWallArea.toFixed(2)} م²</Text>
        </View>
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">التكلفة التقديرية</Text>
          <Text className="mt-2 text-xl font-bold" style={{ color: COLORS.gold }}>{pricePerSquareMeter.trim() ? estimatedCost.toFixed(2) : "—"}</Text>
        </View>
      </View>
      <View className="mb-4 rounded-2xl border border-[#f59e7244] bg-[#f59e7210] p-4">
        <Text className="text-xs leading-5 text-[#f0b58f]">الحصر تقديري: تُخصم مساحة كل باب ونافذة من مجموع مساحة الجدران باستخدام الارتفاع الذي أدخلته. لا يشمل سماكات الجدران أو الهدر أو اللياسة من الجهتين أو بنود الخرسانة والكهرباء والصحي. تأكد أن ارتفاعات الفتحات لا تتجاوز ارتفاع الجدار وأن كل فتحة محسوبة على جدارها الصحيح.</Text>
      </View>
      <SectionTitle>جدول الكميات التقديري</SectionTitle>
      <View className="mb-3 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
        <Text className="mb-3 text-xs leading-5 text-[#8b9bb0]">يشمل التشطيبات والبلوك والبلاط ونقاط الخدمات اعتمادًا على المخطط الحالي. مقاسات البلوك والبلاط افتراضية، ويمكن تطويرها لاحقًا إلى إعدادات مواد قابلة للتعديل.</Text>
        {boq.lines.map((line, index) => (
          <View key={line.code} className={`flex-row items-start justify-between gap-3 py-3 ${index ? "border-t border-[#243448]" : ""}`}>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-[#eef2f7]">{line.title}</Text>
              {line.note ? <Text className="mt-1 text-[10px] leading-4 text-[#8b9bb0]">{line.note}</Text> : null}
            </View>
            <Text className="text-sm font-bold text-[#e8b04b]">{line.quantity.toFixed(line.unit === "قطعة" ? 0 : 2)} {line.unit}</Text>
          </View>
        ))}
        <Text className="mt-2 border-t border-[#243448] pt-3 text-[10px] leading-4 text-[#f0b58f]">تنبيه: هذه كميات استرشادية وليست مخططات تنفيذ أو اعتمادًا هندسيًا. لا تعتمدها للشراء أو البناء قبل مراجعة الأبعاد الفعلية ومواصفات المواد ومهندس مختص.</Text>
      </View>
      <ActionButton icon="grid-outline" onPress={() => selectedId ? router.push({ pathname: "/openings", params: { projectId: selectedId, floorId: selectedFloorId } }) : router.push("/projects")}>{selectedId ? "إدارة الأبواب والنوافذ" : "إنشاء مشروع"}</ActionButton>
      <View className="mt-3">
        <ActionButton icon="create-outline" onPress={() => selectedId ? router.push({ pathname: "/studio", params: { projectId: selectedId, mode: "2d" } }) : router.push("/projects")}>{selectedId ? "العودة إلى محرر المشروع" : "إنشاء مشروع"}</ActionButton>
      </View>
    </Page>
  );
}
