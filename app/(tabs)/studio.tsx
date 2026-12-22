import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  PanResponder,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";

import { COLORS } from "@/components/archon-ui";
import { getProjects, type ArchonProject } from "@/lib/projects";
import {
  findClosedRooms,
  getProjectDrawing,
  saveProjectDrawing,
  type DrawingPoint,
  type WallSegment,
} from "@/lib/drawings";

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 700;
const PIXELS_PER_METER = 40;
const GRID_STEP_METERS = 0.25;

function wallLength(wall: WallSegment) {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

function snapToGrid(value: number) {
  return Math.round(value / GRID_STEP_METERS) * GRID_STEP_METERS;
}

export default function StudioScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const [project, setProject] = useState<ArchonProject | null>(null);
  const [walls, setWalls] = useState<WallSegment[]>([]);
  const [pendingPoint, setPendingPoint] = useState<DrawingPoint | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 1, height: 1 });
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const wallsRef = useRef<WallSegment[]>([]);

  useEffect(() => {
    wallsRef.current = walls;
  }, [walls]);

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!activeProjectId) {
        setError("افتح المحرر من داخل مشروع محفوظ أولًا.");
        setLoading(false);
        return;
      }
      try {
        const [projects, drawing] = await Promise.all([
          getProjects(),
          getProjectDrawing(activeProjectId),
        ]);
        if (!alive) return;
        const found = projects.find((item) => item.id === activeProjectId) ?? null;
        setProject(found);
        setWalls(drawing.walls);
        if (!found) setError("لم يتم العثور على المشروع المرتبط بهذا المخطط.");
      } catch {
        if (alive) setError("تعذّر تحميل المخطط من ذاكرة الجهاز.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [activeProjectId]);

  const persistWalls = useCallback(async (nextWalls: WallSegment[]) => {
    if (!activeProjectId) return;
    setSaving(true);
    try {
      await saveProjectDrawing(activeProjectId, nextWalls);
      setError("");
    } catch {
      setError("تعذّر حفظ التعديل. تحقق من مساحة التخزين ثم حاول مجددًا.");
    } finally {
      setSaving(false);
    }
  }, [activeProjectId]);

  const addPoint = useCallback((event: GestureResponderEvent) => {
    if (loading || !project || !activeProjectId) return;
    const localX = event.nativeEvent.locationX;
    const localY = event.nativeEvent.locationY;
    const visibleWidth = VIEW_WIDTH / zoom;
    const visibleHeight = VIEW_HEIGHT / zoom;
    const viewLeft = (VIEW_WIDTH - visibleWidth) / 2;
    const viewTop = (VIEW_HEIGHT - visibleHeight) / 2;
    const svgX = viewLeft + (localX / canvasSize.width) * visibleWidth;
    const svgY = viewTop + (localY / canvasSize.height) * visibleHeight;
    const point = {
      x: snapToGrid(svgX / PIXELS_PER_METER),
      y: snapToGrid(svgY / PIXELS_PER_METER),
    };

    if (!pendingPoint) {
      setPendingPoint(point);
      return;
    }

    if (Math.hypot(point.x - pendingPoint.x, point.y - pendingPoint.y) < 0.1) {
      setPendingPoint(null);
      return;
    }

    const nextWalls = [
      ...wallsRef.current,
      {
        id: `wall-${Date.now().toString(36)}-${wallsRef.current.length}`,
        start: pendingPoint,
        end: point,
      },
    ];
    wallsRef.current = nextWalls;
    setWalls(nextWalls);
    setPendingPoint(null);
    void persistWalls(nextWalls);
  }, [activeProjectId, canvasSize.height, canvasSize.width, loading, pendingPoint, persistWalls, project, zoom]);

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => false,
    onPanResponderGrant: (event) => addPoint(event),
  }), [addPoint]);

  const handleCanvasLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setCanvasSize({ width: Math.max(width, 1), height: Math.max(height, 1) });
  };

  const undoLastWall = () => {
    if (!walls.length || saving) return;
    const nextWalls = walls.slice(0, -1);
    wallsRef.current = nextWalls;
    setWalls(nextWalls);
    setPendingPoint(null);
    void persistWalls(nextWalls);
  };

  const gridLines = useMemo(() => ({
    vertical: Array.from({ length: Math.floor(VIEW_WIDTH / (PIXELS_PER_METER / 4)) + 1 }, (_, index) => index * (PIXELS_PER_METER / 4)),
    horizontal: Array.from({ length: Math.floor(VIEW_HEIGHT / (PIXELS_PER_METER / 4)) + 1 }, (_, index) => index * (PIXELS_PER_METER / 4)),
  }), []);

  const totalLength = walls.reduce((sum, wall) => sum + wallLength(wall), 0);
  const rooms = useMemo(() => findClosedRooms(walls), [walls]);
  const totalRoomArea = rooms.reduce((sum, room) => sum + room.areaSquareMeters, 0);

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-3">
      <View className="mb-3 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Ionicons name="arrow-forward" size={20} color={COLORS.text} />
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[3px] text-[#e8b04b]">ARCHON • 2D</Text>
          <Text numberOfLines={1} className="mt-1 text-lg font-bold text-[#eef2f7]">{project?.name ?? "محرر المخططات"}</Text>
        </View>
        <View className="h-10 w-10 items-center justify-center rounded-xl border border-[#e8b04b55] bg-[#e8b04b18]">
          <Ionicons name="construct-outline" size={20} color={COLORS.gold} />
        </View>
      </View>

      <View className="mb-3 flex-row items-center justify-between rounded-2xl border border-[#243448] bg-[#111a25] px-3 py-2">
        <View>
          <Text className="text-xs text-[#8b9bb0]">الجدران</Text>
          <Text className="text-base font-bold text-[#eef2f7]">{walls.length}</Text>
        </View>
        <View>
          <Text className="text-xs text-[#8b9bb0]">إجمالي الطول</Text>
          <Text className="text-base font-bold text-[#eef2f7]">{totalLength.toFixed(2)} م</Text>
        </View>
        <View>
          <Text className="text-xs text-[#8b9bb0]">الغرف المغلقة</Text>
          <Text className="text-base font-bold text-[#eef2f7]">{rooms.length} • {totalRoomArea.toFixed(2)} م²</Text>
        </View>
        <View className="items-end">
          <Text className="text-xs text-[#8b9bb0]">الحفظ</Text>
          <Text className="text-sm font-bold" style={{ color: saving ? COLORS.gold : COLORS.green }}>{saving ? "جارٍ الحفظ" : loading ? "تحميل" : "محفوظ"}</Text>
        </View>
      </View>

      {error ? <Text className="mb-2 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-xs leading-5 text-[#f59e72]">{error}</Text> : null}

      <View className="mb-2 flex-row items-center justify-between rounded-xl border border-[#243448] bg-[#111a25] px-3 py-2">
        <Text className="text-xs text-[#8b9bb0]">مقياس العرض</Text>
        <View className="flex-row items-center gap-2">
          <Pressable accessibilityLabel="تصغير المخطط" onPress={() => setZoom((value) => Math.max(1, Number((value - 0.25).toFixed(2))))} disabled={zoom <= 1} className="h-9 w-9 items-center justify-center rounded-lg border border-[#34465d] bg-[#162235] disabled:opacity-40">
            <Ionicons name="remove" size={20} color={COLORS.text} />
          </Pressable>
          <Text className="min-w-12 text-center text-xs font-bold text-[#eef2f7]">{Math.round(zoom * 100)}%</Text>
          <Pressable accessibilityLabel="تكبير المخطط" onPress={() => setZoom((value) => Math.min(3, Number((value + 0.25).toFixed(2))))} disabled={zoom >= 3} className="h-9 w-9 items-center justify-center rounded-lg border border-[#34465d] bg-[#162235] disabled:opacity-40">
            <Ionicons name="add" size={20} color={COLORS.text} />
          </Pressable>
          <Pressable accessibilityLabel="إعادة ضبط التكبير" onPress={() => setZoom(1)} className="h-9 flex-row items-center justify-center gap-1 rounded-lg border border-[#34465d] bg-[#162235] px-3">
            <Ionicons name="scan-outline" size={16} color={COLORS.text} />
            <Text className="text-xs text-[#eef2f7]">ملاءمة</Text>
          </Pressable>
        </View>
      </View>

      <View
        className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-[#34465d] bg-[#0b1420]"
        onLayout={handleCanvasLayout}
        {...responder.panHandlers}
      >
        <Svg width="100%" height="100%" viewBox={`${(VIEW_WIDTH - VIEW_WIDTH / zoom) / 2} ${(VIEW_HEIGHT - VIEW_HEIGHT / zoom) / 2} ${VIEW_WIDTH / zoom} ${VIEW_HEIGHT / zoom}`} preserveAspectRatio="none">
          {gridLines.vertical.map((x) => (
            <Line key={`v-${x}`} x1={x} y1={0} x2={x} y2={VIEW_HEIGHT} stroke={x % PIXELS_PER_METER === 0 ? "#26384d" : "#172536"} strokeWidth={x % PIXELS_PER_METER === 0 ? 1.5 : 0.8} />
          ))}
          {gridLines.horizontal.map((y) => (
            <Line key={`h-${y}`} x1={0} y1={y} x2={VIEW_WIDTH} y2={y} stroke={y % PIXELS_PER_METER === 0 ? "#26384d" : "#172536"} strokeWidth={y % PIXELS_PER_METER === 0 ? 1.5 : 0.8} />
          ))}
          {walls.map((wall) => {
            const x1 = wall.start.x * PIXELS_PER_METER;
            const y1 = wall.start.y * PIXELS_PER_METER;
            const x2 = wall.end.x * PIXELS_PER_METER;
            const y2 = wall.end.y * PIXELS_PER_METER;
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            return (
              <React.Fragment key={wall.id}>
                <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e8b04b" strokeWidth={7} strokeLinecap="square" />
                <Circle cx={x1} cy={y1} r={5} fill="#eef2f7" />
                <Circle cx={x2} cy={y2} r={5} fill="#eef2f7" />
                <SvgText x={midX + 8} y={midY - 10} fill="#eef2f7" fontSize={19}>{wallLength(wall).toFixed(2)} m</SvgText>
              </React.Fragment>
            );
          })}
          {pendingPoint ? <Circle cx={pendingPoint.x * PIXELS_PER_METER} cy={pendingPoint.y * PIXELS_PER_METER} r={10} fill="#35d0e6" stroke="#eef2f7" strokeWidth={3} /> : null}
        </Svg>
        {loading ? <View className="absolute inset-0 items-center justify-center bg-[#080d14cc]"><Text className="text-sm text-[#eef2f7]">جارٍ تحميل المخطط...</Text></View> : null}
        {!loading && walls.length === 0 && !pendingPoint ? (
          <View pointerEvents="none" className="absolute left-0 right-0 top-5 items-center">
            <Text className="rounded-xl bg-[#080d14cc] px-3 py-2 text-xs text-[#b8c4d4]">اضغط نقطتين على الشبكة لرسم أول جدار</Text>
          </View>
        ) : null}
      </View>

      <View className="pb-3 pt-3">
        <View className="mb-2 flex-row gap-2">
          <Pressable onPress={undoLastWall} disabled={!walls.length || saving} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3 opacity-100 disabled:opacity-40">
            <Ionicons name="arrow-undo" size={17} color={COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">تراجع عن آخر جدار</Text>
          </Pressable>
          <Pressable onPress={() => setPendingPoint(null)} disabled={!pendingPoint} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3 disabled:opacity-40">
            <Ionicons name="close-circle-outline" size={17} color={COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">إلغاء نقطة البداية</Text>
          </Pressable>
        </View>
        <View className="rounded-xl border border-[#35d0e633] bg-[#10202a] px-3 py-2">
          <Text className="text-center text-xs leading-5 text-[#9ecbd2]">طريقة الرسم: اضغط نقطة البداية ثم نقطة النهاية. الالتقاط تلقائي كل 25 سم، والأبعاد محفوظة بالمتر.</Text>
        </View>
      </View>
    </View>
  );
}
