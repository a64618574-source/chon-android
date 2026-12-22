import { useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { Pressable, Text, TextInput, View } from "react-native";
import { ActionButton, BrandHeader, COLORS, Page, SectionTitle } from "@/components/archon-ui";
import { getProjects, type ArchonProject } from "@/lib/projects";
import { getProjectDrawing } from "@/lib/drawings";

export default function QuantitiesScreen() {
  const [projects, setProjects] = useState<ArchonProject[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [wallLength, setWallLength] = useState(0);
  const [wallHeight, setWallHeight] = useState("3");
  const [pricePerSquareMeter, setPricePerSquareMeter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getProjects()
      .then((items) => {
        if (!active) return;
        setProjects(items);
        setSelectedId(items[0]?.id ?? "");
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
    if (!selectedId) {
      setWallLength(0);
      return;
    }
    getProjectDrawing(selectedId)
      .then((drawing) => {
        if (!active) return;
        const total = drawing.walls.reduce((sum, wall) => sum + Math.hypot(
          wall.end.x - wall.start.x,
          wall.end.y - wall.start.y,
        ), 0);
        setWallLength(total);
        setError("");
      })
      .catch(() => {
        if (active) setError("تعذّر قراءة مخطط المشروع المحدد.");
      });
    return () => { active = false; };
  }, [selectedId]);

  const height = Math.max(0, Number(wallHeight) || 0);
  const rate = Math.max(0, Number(pricePerSquareMeter) || 0);
  const wallArea = useMemo(() => wallLength * height, [wallLength, height]);
  const estimatedCost = wallArea * rate;
  const selectedProject = projects.find((project) => project.id === selectedId);

  return (
    <Page>
      <BrandHeader title="الكميات والتكاليف" subtitle="حصر أولي مرتبط بجدران مخطط المشروع" />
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
      {error ? <Text className="mb-3 text-xs text-[#f59e72]">{error}</Text> : null}
      <View className="mb-5 rounded-3xl border border-[#243448] bg-[#111a25] p-5">
        <Text className="text-xs text-[#8b9bb0]">إجمالي طول الجدران المرسومة</Text>
        <Text className="mt-1 text-3xl font-bold text-[#eef2f7]">{wallLength.toFixed(2)} م</Text>
        <Text className="mt-1 text-xs text-[#8b9bb0]">{selectedProject?.name ?? "لا يوجد مشروع محدد"}</Text>
        <View className="mt-4 border-t border-[#243448] pt-4">
          <Text className="mb-2 text-sm font-bold text-[#eef2f7]">ارتفاع الجدار (متر)</Text>
          <TextInput value={wallHeight} onChangeText={setWallHeight} keyboardType="decimal-pad" placeholder="3" placeholderTextColor="#718096" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-4 py-3 text-right text-[#eef2f7]" />
          <Text className="mb-2 mt-4 text-sm font-bold text-[#eef2f7]">سعر المتر المربع (اختياري)</Text>
          <TextInput value={pricePerSquareMeter} onChangeText={setPricePerSquareMeter} keyboardType="decimal-pad" placeholder="أدخل السعر" placeholderTextColor="#718096" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-4 py-3 text-right text-[#eef2f7]" />
        </View>
      </View>
      <SectionTitle>نتائج الحصر الأولي</SectionTitle>
      <View className="mb-3 flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">مساحة الجدران النظرية</Text>
          <Text className="mt-2 text-xl font-bold text-[#eef2f7]">{wallArea.toFixed(2)} م²</Text>
        </View>
        <View className="flex-1 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">التكلفة التقديرية</Text>
          <Text className="mt-2 text-xl font-bold" style={{ color: COLORS.gold }}>{pricePerSquareMeter.trim() ? estimatedCost.toFixed(2) : "—"}</Text>
        </View>
      </View>
      <View className="mb-4 rounded-2xl border border-[#f59e7244] bg-[#f59e7210] p-4">
        <Text className="text-xs leading-5 text-[#f0b58f]">هذا حصر هندسي أولي لطول الجدران ومساحتها النظرية فقط. لا يخصم الأبواب والنوافذ، ولا يشمل سماكات الجدران أو الهدر أو بنود الخرسانة والكهرباء والصحي. راجع القياسات والأسعار قبل الشراء أو التنفيذ.</Text>
      </View>
      <ActionButton icon="create-outline" onPress={() => selectedId ? router.push({ pathname: "/studio", params: { projectId: selectedId, mode: "2d" } }) : router.push("/projects")}>{selectedId ? "العودة إلى محرر المشروع" : "إنشاء مشروع"}</ActionButton>
    </Page>
  );
}
