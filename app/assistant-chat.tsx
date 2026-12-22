import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { BrandHeader, COLORS } from "@/components/archon-ui";
import { getProjects, type ArchonProject } from "@/lib/projects";
import { getProjectFloors, type ArchonFloor } from "@/lib/floors";
import { findClosedRooms, getProjectDrawing, type WallSegment, type DetectedRoom } from "@/lib/drawings";
import { getProjectOpenings, type WallOpening } from "@/lib/openings";
import { getProjectSystems, type PlanSystemElement } from "@/lib/systems";
import { buildAssistantReply } from "@/lib/assistant";

type ChatMessage = { id: string; role: "user" | "assistant"; text: string };
const suggestions = ["لخّص مشروعي", "كم مساحة الجدران؟", "افحص المخطط", "صمم غرفة نوم 4×5 م"];

export default function AssistantChatScreen() {
  const params = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const [projects, setProjects] = useState<ArchonProject[]>([]);
  const [selectedId, setSelectedId] = useState(params.projectId ?? "");
  const [floors, setFloors] = useState<ArchonFloor[]>([]);
  const [selectedFloorId, setSelectedFloorId] = useState(params.floorId ?? "ground");
  const [walls, setWalls] = useState<WallSegment[]>([]);
  const [openings, setOpenings] = useState<WallOpening[]>([]);
  const [rooms, setRooms] = useState<DetectedRoom[]>([]);
  const [systems, setSystems] = useState<PlanSystemElement[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([{
    id: "welcome",
    role: "assistant",
    text: "مرحبًا، أنا مساعد ARCHON المحلي. أستطيع قراءة بيانات المشروع المحفوظة ومساعدتك في مراجعة المساحات والكميات والفتحات والخدمات، وإعداد تصور تصميمي نصي مبدئي.",
  }]);

  useEffect(() => {
    let active = true;
    getProjects().then(items => {
      if (!active) return;
      setProjects(items);
      setSelectedId(current => current || params.projectId || items[0]?.id || "");
    }).catch(() => { if (active) setError("تعذّر تحميل المشاريع."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.projectId]);

  useEffect(() => {
    let active = true;
    if (!selectedId) { setFloors([]); return; }
    getProjectFloors(selectedId).then(items => {
      if (!active) return;
      setFloors(items);
      setSelectedFloorId(current => items.some(floor => floor.id === current) ? current : (items[0]?.id ?? "ground"));
    }).catch(() => { if (active) setError("تعذّر تحميل طوابق المشروع."); });
    return () => { active = false; };
  }, [selectedId]);

  const loadContext = useCallback(async () => {
    if (!selectedId) {
      setWalls([]); setOpenings([]); setRooms([]); setSystems([]);
      return;
    }
    try {
      const [drawing, nextOpenings, nextSystems, nextFloors] = await Promise.all([
        getProjectDrawing(selectedId, selectedFloorId),
        getProjectOpenings(selectedId, selectedFloorId),
        getProjectSystems(selectedId, selectedFloorId),
        getProjectFloors(selectedId),
      ]);
      setWalls(drawing.walls);
      setOpenings(nextOpenings);
      setRooms(findClosedRooms(drawing.walls));
      setSystems(nextSystems);
      setFloors(nextFloors);
      setError("");
    } catch {
      setError("تعذّر قراءة بيانات هذا الطابق. جرّب اختيار المشروع أو الطابق مرة أخرى.");
    }
  }, [selectedId, selectedFloorId]);

  useEffect(() => { void loadContext(); }, [loadContext]);
  useFocusEffect(useCallback(() => { void loadContext(); }, [loadContext]));

  const project = projects.find(item => item.id === selectedId);
  const floor = floors.find(item => item.id === selectedFloorId);
  const context = useMemo(() => project ? ({
    projectName: project.name,
    floorName: floor?.name ?? "الطابق المحدد",
    walls, openings, rooms, systems,
  }) : null, [project, floor, walls, openings, rooms, systems]);

  const send = (value = input) => {
    const prompt = value.trim();
    if (!prompt) return;
    const reply = buildAssistantReply(prompt, context);
    const now = Date.now();
    setMessages(current => [...current,
      { id: `user-${now}`, role: "user", text: prompt },
      { id: `assistant-${now}`, role: "assistant", text: reply },
    ]);
    setInput("");
  };

  const openStudio = () => {
    if (!selectedId) { router.push("/projects"); return; }
    router.push({ pathname: "/studio", params: { projectId: selectedId, floorId: selectedFloorId } });
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-[#080d14]" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView className="flex-1 px-5 pt-5" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 20 }}>
        <Pressable onPress={() => router.back()}><Text className="mb-3 text-[#35d0e6]">رجوع</Text></Pressable>
        <BrandHeader title="ARCHON AI" subtitle="مساعد المشروع — قراءة محلية لبيانات المخطط" />
        <View className="mb-3 rounded-2xl border border-[#243448] bg-[#111a25] p-3">
          <Text className="mb-2 text-xs font-bold text-[#8b9bb0]">المشروع النشط</Text>
          {loading ? <Text className="text-sm text-[#eef2f7]">جارٍ تحميل المشاريع...</Text> : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {projects.map(item => (
                <Pressable key={item.id} onPress={() => setSelectedId(item.id)} className={`rounded-xl border px-3 py-2 ${selectedId === item.id ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#0b1420]"}`}>
                  <Text className={`text-xs font-bold ${selectedId === item.id ? "text-[#e8b04b]" : "text-[#eef2f7]"}`}>{item.name}</Text>
                </Pressable>
              ))}
              {!projects.length ? <Text className="text-xs text-[#8b9bb0]">لا توجد مشاريع محفوظة بعد.</Text> : null}
            </ScrollView>
          )}
          {floors.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>
            {floors.map(item => (
              <Pressable key={item.id} onPress={() => setSelectedFloorId(item.id)} className={`rounded-xl border px-3 py-2 ${selectedFloorId === item.id ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#0b1420]"}`}>
                <Text className={`text-xs ${selectedFloorId === item.id ? "text-[#35d0e6]" : "text-[#eef2f7]"}`}>{item.name}</Text>
              </Pressable>
            ))}
          </ScrollView> : null}
          {error ? <Text className="mt-2 text-xs text-[#f59e72]">{error}</Text> : null}
        </View>
        <View className="mb-3 flex-row flex-wrap gap-2">
          {suggestions.map(item => <Pressable key={item} onPress={() => send(item)} className="rounded-full border border-[#35d0e655] bg-[#35d0e610] px-3 py-2"><Text className="text-xs text-[#8ce8f2]">{item}</Text></Pressable>)}
        </View>
        <View className="gap-3">
          {messages.map(item => (
            <View key={item.id} className={`max-w-[94%] rounded-2xl p-4 ${item.role === "user" ? "self-end bg-[#35d0e622]" : "self-start border border-[#243448] bg-[#111a25]"}`}>
              <Text className="mb-1 text-[10px] font-bold text-[#e8b04b]">{item.role === "user" ? "أنت" : "ARCHON ASSISTANT"}</Text>
              <Text className="text-sm leading-6 text-[#eef2f7]">{item.text}</Text>
            </View>
          ))}
        </View>
        <View className="my-4 rounded-2xl border border-[#f59e7244] bg-[#f59e7210] p-3">
          <Text className="text-xs leading-5 text-[#f0b58f]">تنبيه الشفافية: هذه نسخة مساعدة محلية تعتمد على قواعد وبيانات المشروع، وليست نموذج ذكاء اصطناعي سحابيًا بعد. لا تنفذ تعديلات تلقائيًا، ولا تغني عن مراجعة مهندس مختص.</Text>
        </View>
        <Pressable onPress={openStudio} className="mb-4 rounded-xl border border-[#243448] bg-[#162235] p-3">
          <Text className="text-center text-sm font-bold text-[#35d0e6]">فتح محرر المخطط للطابق الحالي</Text>
        </Pressable>
      </ScrollView>
      <View className="flex-row items-end gap-2 border-t border-[#243448] bg-[#080d14] px-4 py-3">
        <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => send()} returnKeyType="send" placeholder="اسأل عن المخطط أو اكتب أبعاد غرفة..." placeholderTextColor={COLORS.muted} multiline className="max-h-28 min-h-12 flex-1 rounded-2xl bg-[#111a25] px-4 py-3 text-right text-[#eef2f7]" />
        <Pressable className="h-12 min-w-14 items-center justify-center rounded-2xl bg-[#e8b04b] px-3" onPress={() => send()}>
          <Text className="font-bold text-[#1c1303]">إرسال</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
