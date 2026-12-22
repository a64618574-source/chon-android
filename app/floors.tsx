import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { addProjectFloor, deleteProjectFloor, getProjectFloors, renameProjectFloor, type ArchonFloor } from "@/lib/floors";

export default function FloorsScreen() {
  const { projectId, selectedFloorId } = useLocalSearchParams<{ projectId?: string; selectedFloorId?: string }>();
  const id = typeof projectId === "string" ? projectId : "";
  const [floors, setFloors] = useState<ArchonFloor[]>([]);
  const [name, setName] = useState("");
  const [elevation, setElevation] = useState("0");
  const [editingId, setEditingId] = useState("");
  const [editName, setEditName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    if (!id) { setError("افتح إدارة الطوابق من داخل مشروع."); setLoading(false); return; }
    getProjectFloors(id).then(items => { if (active) setFloors(items); })
      .catch(() => { if (active) setError("تعذّر تحميل الطوابق."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const add = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const next = await addProjectFloor(id, name, Number(elevation.replace(",", ".")));
      setFloors(next); setName(""); setElevation("0"); setNotice("تم إنشاء الطابق. افتحه لبدء رسم مخطط مستقل.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذّر إنشاء الطابق."); }
    finally { setBusy(false); }
  };
  const rename = async (floorId: string) => {
    setBusy(true); setError("");
    try { setFloors(await renameProjectFloor(id, floorId, editName)); setEditingId(""); setNotice("تم تحديث اسم الطابق."); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذّر تغيير الاسم."); }
    finally { setBusy(false); }
  };
  const remove = async (floorId: string) => {
    setBusy(true); setError(""); setNotice("");
    try { setFloors(await deleteProjectFloor(id, floorId)); setNotice("تم حذف سجل الطابق."); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذّر حذف الطابق."); }
    finally { setBusy(false); }
  };

  return <View className="flex-1 bg-[#080d14] px-4 pt-3">
    <View className="mb-4 flex-row items-center justify-between">
      <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]"><Text className="text-lg text-[#eef2f7]">‹</Text></Pressable>
      <View className="flex-1 items-end px-3"><Text className="text-xs font-bold tracking-[2px] text-[#e8b04b]">ARCHON • FLOORS</Text><Text className="mt-1 text-lg font-bold text-[#eef2f7]">إدارة الطوابق</Text></View>
    </View>
    <ScrollView contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
      <View className="mb-4 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
        <Text className="mb-3 text-sm font-bold text-[#eef2f7]">إضافة طابق</Text>
        <TextInput value={name} onChangeText={setName} placeholder="مثال: الطابق الأول" placeholderTextColor="#718096" className="mb-3 rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]"/>
        <TextInput value={elevation} onChangeText={setElevation} keyboardType="decimal-pad" placeholder="منسوب الطابق بالمتر" placeholderTextColor="#718096" className="mb-3 rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]"/>
        <Pressable disabled={busy || !name.trim()} onPress={() => void add()} className="rounded-xl bg-[#e8b04b] p-3 disabled:opacity-40"><Text className="text-center text-sm font-bold text-[#101722]">إنشاء الطابق</Text></Pressable>
      </View>
      {loading ? <Text className="py-4 text-center text-[#8b9bb0]">جارٍ التحميل...</Text> : null}
      {floors.map((floor, index) => <View key={floor.id} className="mb-3 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
        {editingId === floor.id ? <><TextInput value={editName} onChangeText={setEditName} className="mb-2 rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]"/><View className="flex-row gap-2"><Pressable onPress={() => void rename(floor.id)} disabled={busy} className="flex-1 rounded-lg bg-[#e8b04b] p-3"><Text className="text-center font-bold text-[#101722]">حفظ الاسم</Text></Pressable><Pressable onPress={() => setEditingId("")} className="rounded-lg border border-[#34465d] p-3"><Text className="text-[#eef2f7]">إلغاء</Text></Pressable></View></> :
        <><View className="mb-3 flex-row items-center justify-between"><View><Text className="text-base font-bold text-[#eef2f7]">{floor.name}</Text><Text className="mt-1 text-xs text-[#8b9bb0]">منسوب {floor.elevationMeters.toFixed(2)} م • {index + 1}</Text></View><Text className="text-xs text-[#35d0e6]">{floor.id === (selectedFloorId || "ground") ? "المحدد" : ""}</Text></View>
        <View className="flex-row flex-wrap gap-2">
          <Pressable onPress={() => router.replace({ pathname: "/studio", params: { projectId: id, floorId: floor.id } })} className="rounded-lg bg-[#e8b04b] px-4 py-2"><Text className="text-xs font-bold text-[#101722]">فتح المخطط</Text></Pressable>
          <Pressable onPress={() => { setEditingId(floor.id); setEditName(floor.name); }} className="rounded-lg border border-[#34465d] px-4 py-2"><Text className="text-xs text-[#eef2f7]">إعادة تسمية</Text></Pressable>
          <Pressable onPress={() => void remove(floor.id)} disabled={busy || floors.length <= 1} className="rounded-lg border border-[#f59e7244] px-4 py-2 disabled:opacity-30"><Text className="text-xs text-[#f59e72]">حذف</Text></Pressable>
        </View></>}
      </View>)}
      {error ? <Text className="mb-3 rounded-xl border border-[#f59e7244] p-3 text-xs text-[#f59e72]">{error}</Text> : null}
      {notice ? <Text className="mb-3 rounded-xl border border-[#35d0e644] p-3 text-xs text-[#35d0e6]">{notice}</Text> : null}
      <Text className="mt-2 text-[10px] leading-5 text-[#8b9bb0]">تنبيه: حذف الطابق يزيله من قائمة الطوابق فقط حاليًا؛ لا يُحذف تلقائيًا محتوى المخطط المحفوظ المرتبط به. احتفظ بنسخة قبل الحذف.</Text>
    </ScrollView>
  </View>;
}
