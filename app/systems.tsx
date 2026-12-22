import { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { getProjects, type ArchonProject } from "@/lib/projects";
import { getProjectFloors, type ArchonFloor } from "@/lib/floors";
import {
  addProjectSystemElement,
  countSystemElements,
  getProjectSystems,
  removeProjectSystemElement,
  updateProjectSystemElement,
  addProjectSystemRoute,
  updateProjectSystemRoute,
  getProjectSystemRoutes,
  removeProjectSystemRoute,
  calculateRouteLength,
  analyzeUtilityPlan,
  type PlanSystemRoute,
  type UtilityRouteKind,
  type PlanSystemElement,
  type SystemElementKind,
  type UtilitySystem,
} from "@/lib/systems";

const CATALOG: Record<UtilitySystem, { kind: SystemElementKind; name: string; symbol: string }[]> = {
  electrical: [
    { kind: "light", name: "نقطة إنارة", symbol: "L" },
    { kind: "outlet", name: "مقبس كهرباء", symbol: "P" },
    { kind: "switch", name: "مفتاح إنارة", symbol: "S" },
    { kind: "distribution-board", name: "لوحة توزيع", symbol: "DB" },
  ],
  plumbing: [
    { kind: "sink", name: "مغسلة", symbol: "S" },
    { kind: "toilet", name: "مرحاض", symbol: "WC" },
    { kind: "shower", name: "دش", symbol: "SH" },
    { kind: "floor-drain", name: "مصرف أرضي", symbol: "FD" },
    { kind: "water-heater", name: "سخان مياه", symbol: "WH" },
  ],
};

const SYSTEM_NAMES: Record<UtilitySystem, string> = { electrical: "الكهرباء", plumbing: "السباكة" };
const parseNumber = (value: string) => Number(value.trim().replace(",", "."));

export default function SystemsScreen() {
  const { projectId, floorId } = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const [activeFloorId, setActiveFloorId] = useState(typeof floorId === "string" ? floorId : "ground");
  const [project, setProject] = useState<ArchonProject | null>(null);
  const [floors, setFloors] = useState<ArchonFloor[]>([]);
  const [elements, setElements] = useState<PlanSystemElement[]>([]);
  const [routes, setRoutes] = useState<PlanSystemRoute[]>([]);
  const [routeKind, setRouteKind] = useState<UtilityRouteKind>("lighting");
  const [routeFrom, setRouteFrom] = useState("");
  const [routeTo, setRouteTo] = useState("");
  const [waypointsText, setWaypointsText] = useState("");
  const [routeLabel, setRouteLabel] = useState("");
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [system, setSystem] = useState<UtilitySystem>("electrical");
  const [kind, setKind] = useState<SystemElementKind>("light");
  const [x, setX] = useState("0");
  const [y, setY] = useState("0");
  const [rotation, setRotation] = useState("0");
  const [label, setLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!activeProjectId) {
        setError("افتح أنظمة المبنى من داخل مشروع محفوظ.");
        setLoading(false);
        return;
      }
      try {
        const [projects, projectFloors, saved, savedRoutes] = await Promise.all([
          getProjects(), getProjectFloors(activeProjectId), getProjectSystems(activeProjectId, activeFloorId), getProjectSystemRoutes(activeProjectId, activeFloorId),
        ]);
        if (!alive) return;
        setProject(projects.find(item => item.id === activeProjectId) ?? null);
        setFloors(projectFloors);
        setElements(saved);
        setRoutes(savedRoutes);
        setRouteFrom(current => saved.some(item => item.id === current && item.system === system) ? current : (saved.find(item => item.system === system)?.id ?? ""));
        setRouteTo(current => saved.some(item => item.id === current && item.system === system && item.id !== routeFrom) ? current : (saved.find(item => item.system === system && item.id !== routeFrom)?.id ?? ""));
        if (!projectFloors.some(item => item.id === activeFloorId)) setActiveFloorId(projectFloors[0]?.id ?? "ground");
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "تعذّر تحميل بيانات الأنظمة.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, [activeProjectId, activeFloorId]);

  useEffect(() => {
    if (system === "electrical" && !["lighting", "power"].includes(routeKind)) setRouteKind("lighting");
    if (system === "plumbing" && !["cold-water", "hot-water", "drainage"].includes(routeKind)) setRouteKind("cold-water");
  }, [system, routeKind]);

  useEffect(() => {
    if (system === "electrical" && !["light", "outlet", "switch", "distribution-board"].includes(kind)) setKind("light");
    if (system === "plumbing" && !["sink", "toilet", "shower", "floor-drain", "water-heater"].includes(kind)) setKind("sink");
  }, [system, kind]);

  const visibleElements = useMemo(() => elements.filter(item => item.system === system), [elements, system]);
  const addElement = async () => {
    if (saving) return;
    const px = parseNumber(x), py = parseNumber(y), angle = parseNumber(rotation);
    if (![px, py, angle].every(Number.isFinite)) {
      setError("أدخل إحداثيات وزاوية صحيحة بالأرقام.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const input = { system, kind, x: px, y: py, rotationDegrees: angle, label: label.trim() };
      const updated = editingElementId
        ? await updateProjectSystemElement(activeProjectId, activeFloorId, editingElementId, input)
        : await addProjectSystemElement(activeProjectId, activeFloorId, input);
      setElements(updated);
      if (editingElementId) {
        setRoutes(await getProjectSystemRoutes(activeProjectId, activeFloorId));
        setEditingElementId(null);
        setNotice("تم تعديل العنصر وتحديث نهايات المسارات المرتبطة به.");
      } else setNotice("تمت إضافة العنصر وحفظه في الطابق المحدد.");
      setLabel("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذّر حفظ العنصر.");
    } finally {
      setSaving(false);
    }
  };

  const editElement = (item: PlanSystemElement) => {
    setSystem(item.system); setKind(item.kind); setX(String(item.x)); setY(String(item.y));
    setRotation(String(item.rotationDegrees)); setLabel(item.label); setEditingElementId(item.id);
    setNotice("عدّل بيانات العنصر ثم احفظ التغييرات."); setError("");
  };
  const removeElement = async (id: string) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const updated = await removeProjectSystemElement(activeProjectId, activeFloorId, id);
      setElements(updated);
      setRoutes(await getProjectSystemRoutes(activeProjectId, activeFloorId));
      if (editingElementId === id) setEditingElementId(null);
      setNotice("تم حذف العنصر والمسارات المرتبطة به لمنع بقاء مراجع غير صالحة.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذّر حذف العنصر.");
    } finally {
      setSaving(false);
    }
  };

  const routeElements = elements.filter(item => item.system === system);
  const visibleRoutes = routes.filter(item => item.system === system);
  const audit = useMemo(() => analyzeUtilityPlan(elements, routes), [elements, routes]);
  const parseWaypoints = () => {
    if (!waypointsText.trim()) return [];
    return waypointsText.split(";").map(pair => {
      const values = pair.split(",").map(parseNumber);
      if (values.length !== 2 || !values.every(Number.isFinite)) throw new Error("صيغة نقاط الانعطاف: X,Y;X,Y");
      return { x: values[0], y: values[1] };
    });
  };
  const addRoute = async () => {
    if (saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const input = { system, kind: routeKind, fromElementId: routeFrom, toElementId: routeTo,
        waypoints: parseWaypoints(), label: routeLabel.trim() };
      const updated = editingRouteId
        ? await updateProjectSystemRoute(activeProjectId, activeFloorId, editingRouteId, input)
        : await addProjectSystemRoute(activeProjectId, activeFloorId, input);
      setRoutes(updated); setWaypointsText(""); setRouteLabel("");
      setNotice(editingRouteId ? "تم تحديث المسار وحساب طوله من جديد." : "تم حفظ المسار وحساب طوله الهندسي.");
      setEditingRouteId(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذّر حفظ المسار.");
    } finally { setSaving(false); }
  };
  const editRoute = (route: PlanSystemRoute) => {
    setSystem(route.system); setRouteKind(route.kind); setRouteFrom(route.fromElementId); setRouteTo(route.toElementId);
    setWaypointsText(route.points.slice(1, -1).map(point => `${point.x},${point.y}`).join(";"));
    setRouteLabel(route.label); setEditingRouteId(route.id); setNotice("عدّل المسار ثم احفظ التغييرات."); setError("");
  };
  const deleteRoute = async (id: string) => {
    if (saving) return;
    setSaving(true); setError("");
    try { setRoutes(await removeProjectSystemRoute(activeProjectId, activeFloorId, id)); if (editingRouteId === id) setEditingRouteId(null); setNotice("تم حذف المسار."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذّر حذف المسار."); }
    finally { setSaving(false); }
  };

  const selectedName = CATALOG[system].find(item => item.kind === kind)?.name ?? "";

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-3">
      <View className="mb-4 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Text className="text-lg text-[#eef2f7]">‹</Text>
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[2px] text-[#35d0e6]">ARCHON • BUILDING SYSTEMS</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">الكهرباء والسباكة</Text>
        </View>
        <View className="h-10 w-10 items-center justify-center rounded-xl border border-[#35d0e655] bg-[#35d0e611]">
          <Text className="font-bold text-[#35d0e6]">A</Text>
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <View className="mb-4 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="text-xs text-[#8b9bb0]">المشروع</Text>
          <Text className="mt-1 text-base font-bold text-[#eef2f7]">{project?.name ?? "جارٍ تحميل المشروع..."}</Text>
          <View className="mt-3 flex-row gap-2">
            <View className="flex-1 rounded-xl bg-[#0b1420] p-3">
              <Text className="text-xs text-[#8b9bb0]">نقاط الكهرباء</Text>
              <Text className="mt-1 text-xl font-bold text-[#e8b04b]">{countSystemElements(elements, "electrical")}</Text>
            </View>
            <View className="flex-1 rounded-xl bg-[#0b1420] p-3">
              <Text className="text-xs text-[#8b9bb0]">نقاط السباكة</Text>
              <Text className="mt-1 text-xl font-bold text-[#35d0e6]">{countSystemElements(elements, "plumbing")}</Text>
            </View>
          </View>
        </View>
        {floors.length > 0 ? (
          <View className="mb-4">
            <Text className="mb-2 text-sm font-bold text-[#eef2f7]">الطابق</Text>
            <View className="flex-row flex-wrap gap-2">
              {floors.map(item => <Pressable key={item.id} onPress={() => { setLoading(true); setActiveFloorId(item.id); }} className={`rounded-xl border px-3 py-2 ${activeFloorId === item.id ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#111a25]"}`}><Text className="text-xs font-bold text-[#eef2f7]">{item.name}</Text></Pressable>)}
            </View>
          </View>
        ) : null}
        <View className="mb-4 flex-row gap-2">
          {(["electrical", "plumbing"] as UtilitySystem[]).map(item => <Pressable key={item} onPress={() => setSystem(item)} className={`flex-1 rounded-xl border p-3 ${system === item ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#111a25]"}`}><Text className="text-center text-sm font-bold text-[#eef2f7]">{SYSTEM_NAMES[item]}</Text></Pressable>)}
        </View>
        <View className="mb-4 rounded-2xl border border-[#243448] bg-[#111a25] p-4">
          <Text className="mb-3 text-sm font-bold text-[#eef2f7]">{editingElementId ? "تعديل عنصر المخطط" : "إضافة عنصر إلى المخطط"}</Text>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {CATALOG[system].map(item => <Pressable key={item.kind} onPress={() => setKind(item.kind)} className={`rounded-lg border px-3 py-2 ${kind === item.kind ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#0b1420]"}`}><Text className="text-xs font-bold text-[#eef2f7]">{item.name}</Text></Pressable>)}
          </View>
          <Text className="mb-2 text-xs text-[#8b9bb0]">إحداثيات النقطة بالمتر (X و Y) نسبةً إلى أصل المخطط</Text>
          <View className="mb-3 flex-row gap-2">
            <View className="flex-1"><Text className="mb-1 text-xs text-[#b8c4d4]">X</Text><TextInput value={x} onChangeText={setX} keyboardType="numbers-and-punctuation" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]" /></View>
            <View className="flex-1"><Text className="mb-1 text-xs text-[#b8c4d4]">Y</Text><TextInput value={y} onChangeText={setY} keyboardType="numbers-and-punctuation" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]" /></View>
          </View>
          <View className="mb-3 flex-row gap-2">
            <View className="flex-1"><Text className="mb-1 text-xs text-[#b8c4d4]">الدوران °</Text><TextInput value={rotation} onChangeText={setRotation} keyboardType="numbers-and-punctuation" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]" /></View>
            <View className="flex-1"><Text className="mb-1 text-xs text-[#b8c4d4]">الاسم أو الرقم (اختياري)</Text><TextInput value={label} onChangeText={setLabel} maxLength={40} placeholder={selectedName} placeholderTextColor="#718096" className="rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-[#eef2f7]" /></View>
          </View>
          <Pressable onPress={() => void addElement()} disabled={saving || loading} className="rounded-xl bg-[#e8b04b] p-4 disabled:opacity-40">
            <Text className="text-center text-sm font-bold text-[#101722]">{saving ? "جارٍ الحفظ..." : editingElementId ? "حفظ تعديل العنصر" : "إضافة وحفظ العنصر"}</Text>
          </Pressable>
          {editingElementId ? <Pressable onPress={() => { setEditingElementId(null); setLabel(""); }} className="mt-2 rounded-xl border border-[#34465d] p-3"><Text className="text-center text-xs text-[#b8c4d4]">إلغاء التعديل</Text></Pressable> : null}
        </View>
        <Text className="mb-2 text-sm font-bold text-[#eef2f7]">{SYSTEM_NAMES[system]} • {visibleElements.length} عنصر</Text>
        {loading ? <Text className="py-4 text-center text-sm text-[#8b9bb0]">جارٍ تحميل العناصر...</Text> : null}
        {!loading && visibleElements.length === 0 ? <Text className="mb-3 rounded-xl border border-dashed border-[#34465d] p-4 text-center text-xs text-[#8b9bb0]">لا توجد عناصر في هذا النظام والطابق بعد.</Text> : null}
        {visibleElements.map(item => {
          const name = CATALOG[item.system].find(entry => entry.kind === item.kind)?.name ?? item.kind;
          return <View key={item.id} className="mb-2 flex-row items-center justify-between rounded-xl border border-[#243448] bg-[#111a25] p-3">
            <View className="flex-1">
              <Text className="text-sm font-bold text-[#eef2f7]">{item.label || name}</Text>
              <Text className="mt-1 text-xs text-[#8b9bb0]">{name} • X {item.x.toFixed(2)} م • Y {item.y.toFixed(2)} م • {item.rotationDegrees}°</Text>
            </View>
            <View className="ml-2 gap-2"><Pressable onPress={() => editElement(item)} disabled={saving} className="rounded-lg border border-[#35d0e655] px-3 py-2"><Text className="text-xs font-bold text-[#35d0e6]">تعديل</Text></Pressable><Pressable onPress={() => void removeElement(item.id)} disabled={saving} className="rounded-lg bg-[#8b3b3b] px-3 py-2"><Text className="text-xs font-bold text-white">حذف</Text></Pressable></View>
          </View>;
        })}
        <View className="mb-4 mt-4 rounded-2xl border border-[#35d0e655] bg-[#101b29] p-4">
          <Text className="mb-1 text-sm font-bold text-[#eef2f7]">{editingRouteId ? "تعديل مسار التمديدات" : "مسارات التمديدات"}</Text>
          <Text className="mb-3 text-xs leading-5 text-[#8b9bb0]">اربط نقطتين من النظام نفسه، وأضف نقاط انعطاف اختيارية بصيغة X,Y مفصولة بفاصلة منقوطة. الطول محسوب من هندسة المسار بالمتر.</Text>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {(system === "electrical" ? (["lighting", "power"] as UtilityRouteKind[]) : (["cold-water", "hot-water", "drainage"] as UtilityRouteKind[])).map(item => {
              const names: Record<UtilityRouteKind,string> = { lighting: "إنارة", power: "قوى", "cold-water": "مياه باردة", "hot-water": "مياه ساخنة", drainage: "صرف" };
              return <Pressable key={item} onPress={() => setRouteKind(item)} className={`rounded-lg border px-3 py-2 ${routeKind === item ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#0b1420]"}`}><Text className="text-xs text-[#eef2f7]">{names[item]}</Text></Pressable>;
            })}
          </View>
          <Text className="mb-1 text-xs text-[#b8c4d4]">نقطة البداية</Text>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {routeElements.map(item => <Pressable key={item.id} onPress={() => setRouteFrom(item.id)} className={`rounded-lg border px-2 py-2 ${routeFrom === item.id ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#0b1420]"}`}><Text className="text-xs text-[#eef2f7]">{item.label || item.kind} ({item.x.toFixed(1)},{item.y.toFixed(1)})</Text></Pressable>)}
            {!routeElements.length ? <Text className="text-xs text-[#8b9bb0]">أضف نقطتين على الأقل أولًا.</Text> : null}
          </View>
          <Text className="mb-1 text-xs text-[#b8c4d4]">نقطة النهاية</Text>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {routeElements.filter(item => item.id !== routeFrom).map(item => <Pressable key={item.id} onPress={() => setRouteTo(item.id)} className={`rounded-lg border px-2 py-2 ${routeTo === item.id ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#0b1420]"}`}><Text className="text-xs text-[#eef2f7]">{item.label || item.kind} ({item.x.toFixed(1)},{item.y.toFixed(1)})</Text></Pressable>)}
          </View>
          <TextInput value={waypointsText} onChangeText={setWaypointsText} placeholder="نقاط انعطاف اختيارية: 2,3;4,3" placeholderTextColor="#718096" className="mb-2 rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-sm text-[#eef2f7]" />
          <TextInput value={routeLabel} onChangeText={setRouteLabel} maxLength={40} placeholder="اسم المسار (اختياري)" placeholderTextColor="#718096" className="mb-3 rounded-xl border border-[#34465d] bg-[#0b1420] px-3 py-3 text-right text-sm text-[#eef2f7]" />
          <Pressable onPress={() => void addRoute()} disabled={saving || routeElements.length < 2} className="rounded-xl bg-[#35d0e6] p-3 disabled:opacity-40"><Text className="text-center text-sm font-bold text-[#07131a]">{editingRouteId ? "حفظ تعديل المسار" : "حفظ المسار وحساب الطول"}</Text></Pressable>
          {editingRouteId ? <Pressable onPress={() => { setEditingRouteId(null); setWaypointsText(""); setRouteLabel(""); }} className="mt-2 rounded-xl border border-[#34465d] p-3"><Text className="text-center text-xs text-[#b8c4d4]">إلغاء تعديل المسار</Text></Pressable> : null}
          <Text className="mb-2 mt-4 text-xs font-bold text-[#eef2f7]">المسارات المحفوظة ({visibleRoutes.length})</Text>
          {visibleRoutes.map(route => <View key={route.id} className="mb-2 flex-row items-center justify-between rounded-xl border border-[#243448] bg-[#0b1420] p-3">
            <View className="flex-1"><Text className="text-xs font-bold text-[#eef2f7]">{route.label || route.kind}</Text><Text className="mt-1 text-xs text-[#8b9bb0]">{calculateRouteLength(route.points).toFixed(2)} م • {route.points.length} نقاط</Text></View>
            <View className="ml-2 gap-2"><Pressable onPress={() => editRoute(route)} disabled={saving} className="rounded-lg border border-[#35d0e655] px-3 py-2"><Text className="text-xs text-[#35d0e6]">تعديل</Text></Pressable><Pressable onPress={() => void deleteRoute(route.id)} disabled={saving} className="rounded-lg bg-[#8b3b3b] px-3 py-2"><Text className="text-xs text-white">حذف</Text></Pressable></View>
          </View>)}
          {!visibleRoutes.length ? <Text className="text-xs text-[#8b9bb0]">لا توجد مسارات محفوظة لهذا النظام.</Text> : null}
        </View>
        <View className="mb-4 rounded-2xl border border-[#34465d] bg-[#111a25] p-4">
          <Text className="mb-3 text-sm font-bold text-[#eef2f7]">مراجعة سلامة التمديدات</Text>
          <View className="flex-row gap-2">
            <View className="flex-1 rounded-xl bg-[#0b1420] p-3"><Text className="text-xs text-[#8b9bb0]">طول الكهرباء</Text><Text className="mt-1 font-bold text-[#e8b04b]">{audit.totalRouteLengthMeters.electrical.toFixed(2)} م</Text></View>
            <View className="flex-1 rounded-xl bg-[#0b1420] p-3"><Text className="text-xs text-[#8b9bb0]">طول السباكة</Text><Text className="mt-1 font-bold text-[#35d0e6]">{audit.totalRouteLengthMeters.plumbing.toFixed(2)} م</Text></View>
          </View>
          <Text className="mt-3 text-xs text-[#b8c4d4]">العناصر: {elements.length} • المسارات: {routes.length}</Text>
          {audit.issues.length === 0
            ? <Text className="mt-2 text-xs text-[#7dd3a7]">لم تُكتشف مراجع مفقودة أو أخطاء هندسية أساسية في بيانات المسارات.</Text>
            : <View className="mt-2 gap-2">{audit.issues.map(issue => <Text key={issue.routeId + issue.code} className="text-xs leading-5 text-[#f0b58f]">• {issue.message}</Text>)}</View>}
          <Text className="mt-2 text-[10px] leading-4 text-[#718096]">هذه مراجعة اتساق للبيانات الهندسية وليست اعتمادًا للكود أو حسابًا للأحمال والأقطار.</Text>
        </View>
        {error ? <Text className="mb-3 mt-2 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-xs leading-5 text-[#f59e72]">{error}</Text> : null}
        {notice ? <Text className="mb-3 mt-2 rounded-xl border border-[#35d0e644] bg-[#35d0e611] p-3 text-xs text-[#35d0e6]">{notice}</Text> : null}
        <View className="mt-3 rounded-xl border border-[#f59e7244] bg-[#f59e7210] p-3">
          <Text className="text-xs leading-5 text-[#f0b58f]">هذه نسخة أولية لتوزيع الرموز وحصرها على المخطط. لا تحسب مقاطع الأسلاك أو أحمال الدوائر أو أقطار الأنابيب أو الميول والضغوط، ولا تُستخدم للتنفيذ قبل مراجعة مهندس كهرباء وسباكة وفق الكود المحلي.</Text>
        </View>
      </ScrollView>
    </View>
  );
}
