import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  PanResponder,
  Pressable,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import Svg, { Circle, Line, Rect, Text as SvgText } from "react-native-svg";

import { COLORS } from "@/components/archon-ui";
import { getProjects, type ArchonProject } from "@/lib/projects";
import {
  findClosedRooms,
  getProjectDrawing,
  saveProjectDrawing,
  type DrawingPoint,
  type WallSegment,
} from "@/lib/drawings";
import { getProjectOpenings, saveProjectOpenings, type WallOpening } from "@/lib/openings";
import { getProjectFloors, type ArchonFloor } from "@/lib/floors";
import { DEFAULT_DRAWING_LAYERS, getDrawingLayers, saveDrawingLayers, type DrawingLayerId, type DrawingLayerSettings } from "@/lib/drawing-layers";
import { FURNITURE_CATALOG, getProjectFurniture, saveProjectFurniture, type FurnitureElement } from "@/lib/furniture";
import { getProjectDimensions, saveProjectDimensions, type PlanDimension } from "@/lib/dimensions";
import { getProjectSystems, getProjectSystemRoutes, saveProjectSystems, type PlanSystemElement, type PlanSystemRoute, type SystemElementKind, systemForKind } from "@/lib/systems";

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 700;
const PIXELS_PER_METER = 40;
const GRID_STEP_METERS = 0.25;

type EditorSnapshot = { walls: WallSegment[]; furniture: FurnitureElement[]; dimensions: PlanDimension[]; openings: WallOpening[]; systems: PlanSystemElement[] };
type FurnitureDrag = { id: string; originX: number; originY: number; before: EditorSnapshot; moved: boolean };
const SYSTEM_LABEL: Record<SystemElementKind, string> = { light:"إنارة",outlet:"مقبس",switch:"مفتاح","distribution-board":"لوحة توزيع",sink:"مغسلة",toilet:"مرحاض",shower:"دش","floor-drain":"مصرف","water-heater":"سخان" };
const SYSTEM_GLYPH: Record<SystemElementKind, string> = { light:"✦",outlet:"⊙",switch:"S","distribution-board":"DB",sink:"م",toilet:"WC",shower:"SH","floor-drain":"FD","water-heater":"WH" };

function wallLength(wall: WallSegment) {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

function snapToGrid(value: number) {
  return Math.round(value / GRID_STEP_METERS) * GRID_STEP_METERS;
}

function distanceToSegment(point: DrawingPoint, wall: WallSegment) {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - wall.start.x, point.y - wall.start.y);
  const projection = Math.max(0, Math.min(1, ((point.x - wall.start.x) * dx + (point.y - wall.start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (wall.start.x + projection * dx), point.y - (wall.start.y + projection * dy));
}

export default function StudioScreen() {
  const { projectId, floorId } = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const activeFloorId = typeof floorId === "string" ? floorId : "ground";
  const [floors, setFloors] = useState<ArchonFloor[]>([]);
  const [layers, setLayers] = useState<DrawingLayerSettings>({ ...DEFAULT_DRAWING_LAYERS });
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const undoRef = useRef<EditorSnapshot[]>([]);
  const redoRef = useRef<EditorSnapshot[]>([]);
  const [layersOpen, setLayersOpen] = useState(false);
  const [furniture, setFurniture] = useState<FurnitureElement[]>([]);
  const [dimensions, setDimensions] = useState<PlanDimension[]>([]);
  const [systems, setSystems] = useState<PlanSystemElement[]>([]);
  const [systemRoutes, setSystemRoutes] = useState<PlanSystemRoute[]>([]);
  const [systemKind, setSystemKind] = useState<SystemElementKind>("light");
  const [selectedSystemId, setSelectedSystemId] = useState<string | null>(null);
  const [dimensionStart, setDimensionStart] = useState<DrawingPoint | null>(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const [selectedDimensionId, setSelectedDimensionId] = useState<string | null>(null);
  const [catalogType, setCatalogType] = useState(FURNITURE_CATALOG[0].type);
  const [project, setProject] = useState<ArchonProject | null>(null);
  const [walls, setWalls] = useState<WallSegment[]>([]);
  const [openings, setOpenings] = useState<WallOpening[]>([]);
  const [pendingPoint, setPendingPoint] = useState<DrawingPoint | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 1, height: 1 });
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<"draw" | "select" | "furniture" | "dimension" | "system">("draw");
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [lengthInput, setLengthInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const wallsRef = useRef<WallSegment[]>([]);
  const furnitureRef = useRef<FurnitureElement[]>([]);
  const dimensionsRef = useRef<PlanDimension[]>([]);
  const openingsRef = useRef<WallOpening[]>([]);
  const systemsRef = useRef<PlanSystemElement[]>([]);
  const furnitureDragRef = useRef<FurnitureDrag | null>(null);

  useEffect(() => {
    wallsRef.current = walls;
  }, [walls]);
  useEffect(() => { furnitureRef.current = furniture; }, [furniture]);
  useEffect(() => { dimensionsRef.current = dimensions; }, [dimensions]);
  useEffect(() => { openingsRef.current = openings; }, [openings]);
  useEffect(() => { systemsRef.current = systems; }, [systems]);

  const getEditorSnapshot = (): EditorSnapshot => ({
    walls: wallsRef.current.map(item => ({ ...item, start: { ...item.start }, end: { ...item.end } })),
    furniture: furnitureRef.current.map(item => ({ ...item })),
    dimensions: dimensionsRef.current.map(item => ({ ...item, start: { ...item.start }, end: { ...item.end } })),
    openings: openingsRef.current.map(item => ({ ...item })), systems: systemsRef.current.map(item => ({ ...item })),
  });
  const pushUndo = (snapshot: EditorSnapshot = getEditorSnapshot()) => {
    undoRef.current = [...undoRef.current.slice(-49), snapshot];
    redoRef.current = [];
    setUndoStack(undoRef.current);
    setRedoStack([]);
  };

  useFocusEffect(useCallback(() => {
    let alive = true;
    async function load() {
      if (!activeProjectId) {
        setError("افتح المحرر من داخل مشروع محفوظ أولًا.");
        setLoading(false);
        return;
      }
      try {
        const [projects, drawing, savedOpenings, savedFloors, savedLayers, savedFurniture, savedDimensions, savedSystems, savedRoutes] = await Promise.all([
          getProjects(),
          getProjectDrawing(activeProjectId, activeFloorId),
          getProjectOpenings(activeProjectId, activeFloorId),
          getProjectFloors(activeProjectId),
          getDrawingLayers(activeProjectId, activeFloorId),
          getProjectFurniture(activeProjectId, activeFloorId),
          getProjectDimensions(activeProjectId, activeFloorId),
          getProjectSystems(activeProjectId, activeFloorId),
          getProjectSystemRoutes(activeProjectId, activeFloorId),
        ]);
        if (!alive) return;
        const found = projects.find((item) => item.id === activeProjectId) ?? null;
        setProject(found);
        setFloors(savedFloors);
        setLayers(savedLayers);
        setFurniture(savedFurniture); furnitureRef.current = savedFurniture;
        setDimensions(savedDimensions); dimensionsRef.current = savedDimensions;
        setSystems(savedSystems); systemsRef.current = savedSystems; setSystemRoutes(savedRoutes); setSelectedSystemId(null);
        setDimensionStart(null);
        setSelectedFurnitureId(null);
        setSelectedDimensionId(null);
        undoRef.current = []; redoRef.current = [];
        setUndoStack([]); setRedoStack([]);
        setWalls(drawing.walls);
        wallsRef.current = drawing.walls;
        setOpenings(savedOpenings); openingsRef.current = savedOpenings;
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
  }, [activeProjectId, activeFloorId]));

  const persistWalls = useCallback(async (nextWalls: WallSegment[]) => {
    if (!activeProjectId) return;
    setSaving(true);
    try {
      const currentOpenings = await getProjectOpenings(activeProjectId, activeFloorId);
      const lengths = new Map(nextWalls.map((wall) => [wall.id, wallLength(wall)]));
      const validOpenings = currentOpenings.filter((opening) => {
        const length = lengths.get(opening.wallId);
        return length !== undefined && opening.offsetMeters + opening.widthMeters <= length + 0.0001;
      });
      await Promise.all([
        saveProjectDrawing(activeProjectId, nextWalls, activeFloorId),
        saveProjectOpenings(activeProjectId, validOpenings, activeFloorId),
      ]);
      setOpenings(validOpenings); openingsRef.current = validOpenings;
      setError(validOpenings.length < currentOpenings.length
        ? "تم حذف فتحات خرجت عن حدود الجدار بعد تعديل المخطط."
        : "");
    } catch {
      setError("تعذّر حفظ التعديل. تحقق من مساحة التخزين ثم حاول مجددًا.");
    } finally {
      setSaving(false);
    }
  }, [activeProjectId, activeFloorId]);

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

    if (mode === "dimension") {
      if (!dimensionStart) setDimensionStart(point);
      else {
        const measured = Math.hypot(point.x - dimensionStart.x, point.y - dimensionStart.y);
        if (measured >= 0.1) {
          pushUndo();
          const next = [...dimensionsRef.current, { id: `dimension-${Date.now().toString(36)}-${dimensionsRef.current.length}`, start: dimensionStart, end: point, offsetMeters: 0.35, label: `${measured.toFixed(2)} m`, createdAt: new Date().toISOString() }];
          dimensionsRef.current = next; setDimensions(next);
          void saveProjectDimensions(activeProjectId, activeFloorId, next).catch(() => setError("تعذّر حفظ البُعد الهندسي."));
        }
        setDimensionStart(null);
      }
      return;
    }

    if (mode === "furniture") {
      const catalogItem = FURNITURE_CATALOG.find(item => item.type === catalogType);
      if (catalogItem) {
        pushUndo();
        const next = [...furnitureRef.current, { id: `furniture-${Date.now().toString(36)}-${furnitureRef.current.length}`, type: catalogItem.type, name: catalogItem.name, x: point.x, y: point.y, widthMeters: catalogItem.widthMeters, depthMeters: catalogItem.depthMeters, rotationDegrees: 0, color: catalogItem.color, createdAt: new Date().toISOString() }];
        furnitureRef.current = next; setFurniture(next);
        setSelectedFurnitureId(next[next.length - 1].id);
        void saveProjectFurniture(activeProjectId, activeFloorId, next).catch(() => setError("تعذّر حفظ عنصر الأثاث."));
      }
      return;
    }

    if (mode === "system") {
      pushUndo();
      const next = [...systemsRef.current, { id:`system-${Date.now().toString(36)}-${systemsRef.current.length}`, system:systemForKind(systemKind), kind:systemKind, x:point.x, y:point.y, rotationDegrees:0, label:SYSTEM_LABEL[systemKind], createdAt:new Date().toISOString() }];
      systemsRef.current=next; setSystems(next); setSelectedSystemId(next[next.length-1].id);
      void saveProjectSystems(activeProjectId,next,activeFloorId).catch(()=>setError("تعذّر حفظ رمز النظام.")); return;
    }
    if (mode === "select") {
      setSelectedDimensionId(null);
      const nearestSystem = systemsRef.current.map(item=>({item,distance:Math.hypot(point.x-item.x,point.y-item.y)})).sort((a,b)=>a.distance-b.distance)[0];
      if(nearestSystem && nearestSystem.distance<=0.55){setSelectedSystemId(nearestSystem.item.id);setSelectedFurnitureId(null);setSelectedWallId(null);return;}
      setSelectedSystemId(null);
      const nearestFurniture = furniture.map(item => ({ item, distance: Math.hypot(point.x - item.x, point.y - item.y) })).sort((a,b) => a.distance - b.distance)[0];
      if (nearestFurniture && nearestFurniture.distance <= Math.max(nearestFurniture.item.widthMeters, nearestFurniture.item.depthMeters) / 2 + 0.25) {
        setSelectedFurnitureId(nearestFurniture.item.id);
        setSelectedWallId(null);
        furnitureDragRef.current = { id: nearestFurniture.item.id, originX: nearestFurniture.item.x, originY: nearestFurniture.item.y, before: getEditorSnapshot(), moved: false };
        return;
      }
      setSelectedFurnitureId(null);
      furnitureDragRef.current = null;
      const nearestDimension = dimensions.map(dimension => {
        const dx = dimension.end.x - dimension.start.x, dy = dimension.end.y - dimension.start.y;
        const length = Math.hypot(dx, dy) || 1;
        const ox = -dy / length * dimension.offsetMeters, oy = dx / length * dimension.offsetMeters;
        return { dimension, distance: distanceToSegment(point, { id: dimension.id, start: { x: dimension.start.x + ox, y: dimension.start.y + oy }, end: { x: dimension.end.x + ox, y: dimension.end.y + oy } }) };
      }).sort((a, b) => a.distance - b.distance)[0];
      if (nearestDimension && nearestDimension.distance <= 0.35) {
        setSelectedDimensionId(nearestDimension.dimension.id);
        setSelectedWallId(null);
        return;
      }
      setSelectedDimensionId(null);
      const nearest = wallsRef.current
        .map((wall) => ({ wall, distance: distanceToSegment(point, wall) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (nearest && nearest.distance <= 0.6) {
        setSelectedWallId(nearest.wall.id);
        setLengthInput(wallLength(nearest.wall).toFixed(2));
      } else {
        setSelectedWallId(null);
      }
      return;
    }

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
    pushUndo();
    wallsRef.current = nextWalls;
    setWalls(nextWalls);
    setPendingPoint(null);
    void persistWalls(nextWalls);
  }, [activeFloorId, activeProjectId, canvasSize.height, canvasSize.width, catalogType, dimensionStart, dimensions, furniture, loading, mode, pendingPoint, persistWalls, project, zoom]);

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_event, gesture) => mode === "select" && Math.hypot(gesture.dx, gesture.dy) > 3,
    onPanResponderGrant: (event) => { furnitureDragRef.current = null; addPoint(event); },
    onPanResponderMove: (_event, gesture) => {
      const drag = furnitureDragRef.current;
      if (!drag || mode !== "select") return;
      const metersPerPixelX = (VIEW_WIDTH / zoom / canvasSize.width) / PIXELS_PER_METER;
      const metersPerPixelY = (VIEW_HEIGHT / zoom / canvasSize.height) / PIXELS_PER_METER;
      const nextX = snapToGrid(drag.originX + gesture.dx * metersPerPixelX);
      const nextY = snapToGrid(drag.originY + gesture.dy * metersPerPixelY);
      drag.moved = drag.moved || Math.hypot(nextX - drag.originX, nextY - drag.originY) >= GRID_STEP_METERS;
      const next = furnitureRef.current.map(item => item.id === drag.id ? { ...item, x: nextX, y: nextY } : item);
      furnitureRef.current = next; setFurniture(next);
    },
    onPanResponderRelease: () => {
      const drag = furnitureDragRef.current;
      if (drag?.moved) {
        pushUndo(drag.before);
        void saveProjectFurniture(activeProjectId, activeFloorId, furnitureRef.current).catch(() => setError("تعذّر حفظ موضع الأثاث."));
      }
      furnitureDragRef.current = null;
    },
    onPanResponderTerminate: () => {
      const drag = furnitureDragRef.current;
      if (drag?.moved) {
        pushUndo(drag.before);
        void saveProjectFurniture(activeProjectId, activeFloorId, furnitureRef.current).catch(() => setError("تعذّر حفظ موضع الأثاث."));
      }
      furnitureDragRef.current = null;
    },
  }), [activeFloorId, activeProjectId, addPoint, canvasSize.height, canvasSize.width, mode, zoom]);

  const selectedWall = walls.find((wall) => wall.id === selectedWallId) ?? null;
  const selectedFurniture = furniture.find(item => item.id === selectedFurnitureId) ?? null;
  const selectedDimension = dimensions.find(item => item.id === selectedDimensionId) ?? null;
  const selectedSystem = systems.find(item => item.id === selectedSystemId) ?? null;
  const updateFurniture = (updater: (item: FurnitureElement) => FurnitureElement | null) => {
    if (!selectedFurnitureId) return;
    pushUndo();
    const next = furnitureRef.current.map(item => item.id === selectedFurnitureId ? updater(item) : item).filter((item): item is FurnitureElement => item !== null);
    furnitureRef.current = next; setFurniture(next);
    void saveProjectFurniture(activeProjectId, activeFloorId, next).catch(() => setError("تعذّر حفظ تعديل الأثاث."));
  };

  const updateDimension = (updater: (dimension: PlanDimension) => PlanDimension | null) => {
    if (!selectedDimensionId) return;
    pushUndo();
    const next = dimensionsRef.current.map(item => item.id === selectedDimensionId ? updater(item) : item).filter((item): item is PlanDimension => item !== null);
    dimensionsRef.current = next; setDimensions(next);
    if (!next.some(item => item.id === selectedDimensionId)) setSelectedDimensionId(null);
    void saveProjectDimensions(activeProjectId, activeFloorId, next).catch(() => setError("تعذّر حفظ تعديل البُعد الهندسي."));
  };

  const updateSelectedSystem=(updater:(item:PlanSystemElement)=>PlanSystemElement|null)=>{if(!selectedSystemId)return;pushUndo();const next=systemsRef.current.map(item=>item.id===selectedSystemId?updater(item):item).filter((item):item is PlanSystemElement=>item!==null);systemsRef.current=next;setSystems(next);if(!next.some(item=>item.id===selectedSystemId))setSelectedSystemId(null);void saveProjectSystems(activeProjectId,next,activeFloorId).catch(()=>setError("تعذّر حفظ تعديل رمز النظام."));};
  const moveSelectedSystem=(dx:number,dy:number)=>updateSelectedSystem(item=>({...item,x:snapToGrid(item.x+dx),y:snapToGrid(item.y+dy)}));

  const moveSelectedFurniture = (dx: number, dy: number) => {
    updateFurniture(item => ({ ...item, x: Math.round((item.x + dx) / GRID_STEP_METERS) * GRID_STEP_METERS, y: Math.round((item.y + dy) / GRID_STEP_METERS) * GRID_STEP_METERS }));
  };

  const applyWallLength = () => {
    if (!selectedWall || saving) return;
    const requestedLength = Number(lengthInput.replace(",", "."));
    if (!Number.isFinite(requestedLength) || requestedLength < 0.1 || requestedLength > 100) {
      setError("أدخل طولًا بين 0.10 و100 متر.");
      return;
    }
    const dx = selectedWall.end.x - selectedWall.start.x;
    const dy = selectedWall.end.y - selectedWall.start.y;
    const currentLength = Math.hypot(dx, dy);
    if (currentLength === 0) {
      setError("لا يمكن تعديل جدار طوله صفر.");
      return;
    }
    const scale = requestedLength / currentLength;
    const nextWalls = wallsRef.current.map((wall) => wall.id === selectedWall.id
      ? { ...wall, end: { x: selectedWall.start.x + dx * scale, y: selectedWall.start.y + dy * scale } }
      : wall);
    pushUndo();
    wallsRef.current = nextWalls;
    setWalls(nextWalls);
    setError("");
    void persistWalls(nextWalls);
  };

  const handleCanvasLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setCanvasSize({ width: Math.max(width, 1), height: Math.max(height, 1) });
  };

  const restoreEditorSnapshot = async (snapshot: EditorSnapshot) => {
    wallsRef.current = snapshot.walls; furnitureRef.current = snapshot.furniture; dimensionsRef.current = snapshot.dimensions; openingsRef.current = snapshot.openings; systemsRef.current=snapshot.systems;
    setWalls(snapshot.walls); setFurniture(snapshot.furniture); setDimensions(snapshot.dimensions); setOpenings(snapshot.openings); setSystems(snapshot.systems);
    setPendingPoint(null); setDimensionStart(null); setSelectedFurnitureId(null); setSelectedDimensionId(null); setSelectedWallId(null);
    setSaving(true);
    try {
      await Promise.all([
        saveProjectDrawing(activeProjectId, snapshot.walls, activeFloorId),
        saveProjectFurniture(activeProjectId, activeFloorId, snapshot.furniture),
        saveProjectDimensions(activeProjectId, activeFloorId, snapshot.dimensions),
        saveProjectOpenings(activeProjectId, snapshot.openings, activeFloorId),
        saveProjectSystems(activeProjectId,snapshot.systems,activeFloorId),
      ]);
      setError("");
    } catch { setError("تعذّر حفظ حالة التراجع أو الإعادة."); }
    finally { setSaving(false); }
  };
  const undo = () => {
    if (!undoRef.current.length || saving) return;
    const previous = undoRef.current[undoRef.current.length - 1];
    redoRef.current = [...redoRef.current, getEditorSnapshot()].slice(-50);
    undoRef.current = undoRef.current.slice(0, -1);
    setUndoStack(undoRef.current); setRedoStack(redoRef.current);
    void restoreEditorSnapshot(previous);
  };
  const redo = () => {
    if (!redoRef.current.length || saving) return;
    const next = redoRef.current[redoRef.current.length - 1];
    undoRef.current = [...undoRef.current, getEditorSnapshot()].slice(-50);
    redoRef.current = redoRef.current.slice(0, -1);
    setUndoStack(undoRef.current); setRedoStack(redoRef.current);
    void restoreEditorSnapshot(next);
  };
  const toggleLayer = (layer: DrawingLayerId) => {
    const next = { ...layers, [layer]: !layers[layer] };
    setLayers(next);
    void saveDrawingLayers(activeProjectId, activeFloorId, next).catch(() => setError("تعذّر حفظ إعدادات الطبقات."));
  };

  const gridLines = useMemo(() => ({
    vertical: Array.from({ length: Math.floor(VIEW_WIDTH / (PIXELS_PER_METER / 4)) + 1 }, (_, index) => index * (PIXELS_PER_METER / 4)),
    horizontal: Array.from({ length: Math.floor(VIEW_HEIGHT / (PIXELS_PER_METER / 4)) + 1 }, (_, index) => index * (PIXELS_PER_METER / 4)),
  }), []);

  const totalLength = walls.reduce((sum, wall) => sum + wallLength(wall), 0);
  const activeFloor = floors.find((floor) => floor.id === activeFloorId) ?? floors[0];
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
          <Text numberOfLines={1} className="mt-1 text-lg font-bold text-[#eef2f7]">{project?.name ?? "محرر المخططات"} • {activeFloor?.name ?? "الطابق الأرضي"}</Text>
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
          {layers.grid ? gridLines.vertical.map((x) => (
            <Line key={`v-${x}`} x1={x} y1={0} x2={x} y2={VIEW_HEIGHT} stroke={x % PIXELS_PER_METER === 0 ? "#26384d" : "#172536"} strokeWidth={x % PIXELS_PER_METER === 0 ? 1.5 : 0.8} />
          )) : null}
          {layers.grid ? gridLines.horizontal.map((y) => (
            <Line key={`h-${y}`} x1={0} y1={y} x2={VIEW_WIDTH} y2={y} stroke={y % PIXELS_PER_METER === 0 ? "#26384d" : "#172536"} strokeWidth={y % PIXELS_PER_METER === 0 ? 1.5 : 0.8} />
          )) : null}
          {layers.walls ? walls.map((wall) => {
            const x1 = wall.start.x * PIXELS_PER_METER;
            const y1 = wall.start.y * PIXELS_PER_METER;
            const x2 = wall.end.x * PIXELS_PER_METER;
            const y2 = wall.end.y * PIXELS_PER_METER;
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            return (
              <React.Fragment key={wall.id}>
                <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={wall.id === selectedWallId ? "#35d0e6" : "#e8b04b"} strokeWidth={wall.id === selectedWallId ? 11 : 7} strokeLinecap="square" />
                {openings.filter((opening) => opening.wallId === wall.id && (opening.kind === "door" ? layers.doors : layers.windows)).map((opening) => {
                  const length = wallLength(wall);
                  if (length <= 0) return null;
                  const dx = (x2 - x1) / length;
                  const dy = (y2 - y1) / length;
                  const startDistance = opening.offsetMeters * PIXELS_PER_METER;
                  const endDistance = (opening.offsetMeters + opening.widthMeters) * PIXELS_PER_METER;
                  const sx = x1 + dx * startDistance;
                  const sy = y1 + dy * startDistance;
                  const ex = x1 + dx * endDistance;
                  const ey = y1 + dy * endDistance;
                  const nx = -dy * 7;
                  const ny = dx * 7;
                  const markerColor = opening.kind === "door" ? "#f59e72" : "#35d0e6";
                  return (
                    <React.Fragment key={opening.id}>
                      <Line x1={sx} y1={sy} x2={ex} y2={ey} stroke="#0b1420" strokeWidth={12} />
                      <Line x1={sx + nx} y1={sy + ny} x2={sx - nx} y2={sy - ny} stroke={markerColor} strokeWidth={2.5} />
                      <Line x1={ex + nx} y1={ey + ny} x2={ex - nx} y2={ey - ny} stroke={markerColor} strokeWidth={2.5} />
                      <SvgText x={(sx + ex) / 2 - 4} y={(sy + ey) / 2 - 8} fill={markerColor} fontSize={16}>{opening.kind === "door" ? "D" : "W"}</SvgText>
                    </React.Fragment>
                  );
                })}
                <Circle cx={x1} cy={y1} r={5} fill="#eef2f7" />
                <Circle cx={x2} cy={y2} r={5} fill="#eef2f7" />
                {layers.dimensions ? <SvgText x={midX + 8} y={midY - 10} fill="#eef2f7" fontSize={19}>{wallLength(wall).toFixed(2)} m</SvgText> : null}
              </React.Fragment>
            );
          }) : null}
          {layers.dimensions ? dimensions.map(dimension => {
            const x1 = dimension.start.x * PIXELS_PER_METER, y1 = dimension.start.y * PIXELS_PER_METER;
            const x2 = dimension.end.x * PIXELS_PER_METER, y2 = dimension.end.y * PIXELS_PER_METER;
            const length = Math.hypot(x2 - x1, y2 - y1) || 1;
            const ox = -(y2 - y1) / length * dimension.offsetMeters * PIXELS_PER_METER;
            const oy = (x2 - x1) / length * dimension.offsetMeters * PIXELS_PER_METER;
            const ax = x1 + ox, ay = y1 + oy, bx = x2 + ox, by = y2 + oy;
            return <React.Fragment key={dimension.id}>
              <Line x1={x1} y1={y1} x2={ax} y2={ay} stroke="#35d0e6" strokeWidth={1.2} />
              <Line x1={x2} y1={y2} x2={bx} y2={by} stroke="#35d0e6" strokeWidth={1.2} />
              <Line x1={ax} y1={ay} x2={bx} y2={by} stroke="#35d0e6" strokeWidth={1.8} />
              <SvgText x={(ax + bx) / 2} y={(ay + by) / 2 - 7} fill="#35d0e6" fontSize={16} textAnchor="middle">{dimension.label}</SvgText>
            </React.Fragment>;
          }) : null}
          {layers.furniture ? furniture.map(item => {
            const x = item.x * PIXELS_PER_METER; const y = item.y * PIXELS_PER_METER;
            const width = item.widthMeters * PIXELS_PER_METER; const height = item.depthMeters * PIXELS_PER_METER;
            return <React.Fragment key={item.id}>
              <Rect x={x - width / 2} y={y - height / 2} width={width} height={height} rx={3} fill={item.color} fillOpacity={0.72} stroke={item.id === selectedFurnitureId ? "#35d0e6" : "#d8e1eb"} strokeWidth={item.id === selectedFurnitureId ? 3 : 1.5} transform={`rotate(${item.rotationDegrees} ${x} ${y})`} />
              <SvgText x={x} y={y + 4} textAnchor="middle" fill="#101722" fontSize={Math.max(9, Math.min(15, width / 5))} transform={`rotate(${item.rotationDegrees} ${x} ${y})`}>{item.name}</SvgText>
            </React.Fragment>;
          }) : null}
          {layers.systems ? systemRoutes.map(route => {
            const color = route.system === "electrical" ? "#f5c451" : "#54c7b5";
            const length = route.points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route.points[index].x, point.y - route.points[index].y), 0);
            return <React.Fragment key={route.id}>
              {route.points.slice(1).map((point, index) => <Line key={`${route.id}-segment-${index}`} x1={route.points[index].x * PIXELS_PER_METER} y1={route.points[index].y * PIXELS_PER_METER} x2={point.x * PIXELS_PER_METER} y2={point.y * PIXELS_PER_METER} stroke={color} strokeWidth={3.5} strokeLinecap="round" strokeDasharray="8 5" />)}
              {route.points.slice(1, -1).map((point, index) => <Circle key={`${route.id}-bend-${index}`} cx={point.x * PIXELS_PER_METER} cy={point.y * PIXELS_PER_METER} r={4.5} fill="#101722" stroke={color} strokeWidth={2} />)}
              <SvgText x={route.points[Math.floor(route.points.length / 2)].x * PIXELS_PER_METER} y={route.points[Math.floor(route.points.length / 2)].y * PIXELS_PER_METER - 9} fill={color} fontSize={11} textAnchor="middle">{route.label || (route.system === "electrical" ? "مسار كهرباء" : "مسار سباكة")} • {length.toFixed(2)}m</SvgText>
            </React.Fragment>;
          }) : null}
          {layers.systems ? systems.map(item=>{const x=item.x*PIXELS_PER_METER,y=item.y*PIXELS_PER_METER,color=item.system==="electrical"?"#f5c451":"#54c7b5";return <React.Fragment key={item.id}><Circle cx={x} cy={y} r={item.id===selectedSystemId?17:14} fill="#101722" stroke={item.id===selectedSystemId?"#35d0e6":color} strokeWidth={2.5}/><SvgText x={x} y={y+4} fill={color} fontSize={10} textAnchor="middle" transform={`rotate(${item.rotationDegrees} ${x} ${y})`}>{SYSTEM_GLYPH[item.kind]}</SvgText><SvgText x={x} y={y+26} fill="#eef2f7" fontSize={10} textAnchor="middle">{item.label}</SvgText></React.Fragment>}) : null}
          {dimensionStart ? <Circle cx={dimensionStart.x * PIXELS_PER_METER} cy={dimensionStart.y * PIXELS_PER_METER} r={7} fill="#35d0e6" stroke="#eef2f7" strokeWidth={2} /> : null}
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
          <Pressable onPress={() => router.push({ pathname: "/floors", params: { projectId: activeProjectId, selectedFloorId: activeFloorId } })} className="flex-1 rounded-xl border border-[#34465d] bg-[#162235] p-3"><Text className="text-center text-xs font-bold text-[#eef2f7]">الطوابق • {floors.length}</Text></Pressable>
          <Pressable onPress={() => setLayersOpen(value => !value)} className="flex-1 rounded-xl border border-[#34465d] bg-[#162235] p-3"><Text className="text-center text-xs font-bold text-[#eef2f7]">الطبقات</Text></Pressable>
          <Pressable onPress={() => router.push({ pathname: "/export", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="flex-1 rounded-xl border border-[#35d0e655] bg-[#10202a] p-3"><Text className="text-center text-xs font-bold text-[#35d0e6]">تصدير DXF</Text></Pressable>
        </View>
        {layersOpen ? <View className="mb-2 flex-row flex-wrap gap-2 rounded-xl border border-[#243448] bg-[#111a25] p-3">
          {([{id:"walls",label:"الجدران"},{id:"doors",label:"الأبواب"},{id:"windows",label:"النوافذ"},{id:"furniture",label:"الأثاث"},{id:"dimensions",label:"الأبعاد"},{id:"grid",label:"الشبكة"},{id:"systems",label:"الكهرباء والسباكة"}] as {id:DrawingLayerId;label:string}[]).map(item => <Pressable key={item.id} onPress={() => toggleLayer(item.id)} className={`rounded-lg border px-3 py-2 ${layers[item.id] ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#0b1420]"}`}><Text className="text-xs text-[#eef2f7]">{layers[item.id] ? "✓ " : ""}{item.label}</Text></Pressable>)}
        </View> : null}
        <View className="mb-2 flex-row flex-wrap gap-2">
          {floors.map(floor => <Pressable key={floor.id} onPress={() => router.replace({ pathname: "/studio", params: { projectId: activeProjectId, floorId: floor.id } })} className={`rounded-lg border px-3 py-2 ${floor.id === activeFloorId ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#111a25]"}`}><Text className="text-xs text-[#eef2f7]">{floor.name}</Text></Pressable>)}
        </View>
        <View className="mb-2 flex-row gap-2">
          <Pressable onPress={() => { setMode("draw"); setSelectedWallId(null); setSelectedFurnitureId(null); setPendingPoint(null); }} className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border p-3 ${mode === "draw" ? "border-[#e8b04b] bg-[#e8b04b22]" : "border-[#34465d] bg-[#162235]"}`}>
            <Ionicons name="pencil" size={16} color={mode === "draw" ? COLORS.gold : COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">رسم جدار</Text>
          </Pressable>
          <Pressable onPress={() => { setMode("select"); setPendingPoint(null); setSelectedFurnitureId(null); }} className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border p-3 ${mode === "select" ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#162235]"}`}>
            <Ionicons name="scan-outline" size={16} color={mode === "select" ? "#35d0e6" : COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">تحديد جدار</Text>
          </Pressable>
        <Pressable onPress={() => { setMode("furniture"); setSelectedWallId(null); setPendingPoint(null); }} className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border p-3 ${mode === "furniture" ? "border-[#a78bfa] bg-[#a78bfa22]" : "border-[#34465d] bg-[#162235]"}`}><Ionicons name="cube-outline" size={16} color={mode === "furniture" ? "#a78bfa" : COLORS.text} /><Text className="text-xs font-bold text-[#eef2f7]">الأثاث</Text></Pressable>
          <Pressable onPress={() => { setMode("system"); setPendingPoint(null); setDimensionStart(null); setSelectedWallId(null); setSelectedFurnitureId(null); setSelectedSystemId(null); }} className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border p-3 ${mode==="system"?"border-[#54c7b5] bg-[#54c7b522]":"border-[#34465d] bg-[#162235]"}`}><Ionicons name="git-network-outline" size={16} color="#54c7b5"/><Text className="text-xs font-bold text-[#eef2f7]">أنظمة المبنى</Text></Pressable>
          <Pressable onPress={() => { setMode("dimension"); setDimensionStart(null); setPendingPoint(null); setSelectedWallId(null); setSelectedFurnitureId(null); }} className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border p-3 ${mode === "dimension" ? "border-[#35d0e6] bg-[#35d0e622]" : "border-[#34465d] bg-[#162235]"}`}><Ionicons name="resize-outline" size={16} color={mode === "dimension" ? "#35d0e6" : COLORS.text} /><Text className="text-xs font-bold text-[#eef2f7]">الأبعاد اليدوية</Text></Pressable>
        </View>

        {mode === "system" ? (<View className="mb-2 rounded-xl border border-[#54c7b555] bg-[#102522] p-3"><Text className="mb-2 text-xs font-bold text-[#8fe0d2]">اختر رمزًا ثم المس مكانه على المخطط</Text><View className="flex-row flex-wrap gap-2">{(["light","outlet","switch","distribution-board","sink","toilet","shower","floor-drain","water-heater"] as SystemElementKind[]).map(kind=><Pressable key={kind} onPress={()=>setSystemKind(kind)} className={`rounded-lg border px-3 py-2 ${systemKind===kind?"border-[#54c7b5] bg-[#54c7b522]":"border-[#34465d] bg-[#0b1420]"}`}><Text className="text-[10px] text-[#eef2f7]">{SYSTEM_LABEL[kind]}</Text></Pressable>)}</View><Text className="mt-2 text-[10px] text-[#8b9bb0]">رموز تخطيطية أولية وليست مخطط تنفيذ معتمد.</Text></View>) : null}

        {mode === "furniture" ? (
          <View className="mb-2 rounded-xl border border-[#a78bfa55] bg-[#17152a] p-3">
            <Text className="mb-2 text-xs font-bold text-[#c4b5fd]">اختر عنصرًا ثم اضغط مكانه في المخطط</Text>
            <View className="flex-row flex-wrap gap-2">{FURNITURE_CATALOG.map(item => <Pressable key={item.type} onPress={() => setCatalogType(item.type)} className={`rounded-lg border px-3 py-2 ${catalogType === item.type ? "border-[#a78bfa] bg-[#a78bfa22]" : "border-[#34465d] bg-[#0b1420]"}`}><Text className="text-[10px] text-[#eef2f7]">{item.name}</Text></Pressable>)}</View>
          </View>
        ) : null}

        {mode === "select" ? (
          <View className="mb-2 rounded-xl border border-[#35d0e633] bg-[#10202a] p-3">
            {selectedFurniture ? (
              <>
                <Text className="mb-2 text-xs font-bold text-[#c4b5fd]">العنصر المحدد: {selectedFurniture.name}</Text>
                <View className="flex-row flex-wrap gap-2">
                  <Pressable onPress={() => moveSelectedFurniture(0, -GRID_STEP_METERS)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">أعلى 25 سم</Text></Pressable>
                  <Pressable onPress={() => moveSelectedFurniture(0, GRID_STEP_METERS)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">أسفل 25 سم</Text></Pressable>
                  <Pressable onPress={() => moveSelectedFurniture(-GRID_STEP_METERS, 0)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">يسار 25 سم</Text></Pressable>
                  <Pressable onPress={() => moveSelectedFurniture(GRID_STEP_METERS, 0)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">يمين 25 سم</Text></Pressable>
                  <Pressable onPress={() => updateFurniture(item => ({ ...item, rotationDegrees: (item.rotationDegrees + 15) % 360 }))} className="rounded-lg bg-[#6d5aa6] px-3 py-3"><Text className="text-xs font-bold text-white">تدوير 15°</Text></Pressable>
                  <Pressable onPress={() => updateFurniture(item => ({ ...item, widthMeters: Math.min(20, item.widthMeters + 0.1) }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">عرض +10 سم</Text></Pressable>
                  <Pressable onPress={() => updateFurniture(item => ({ ...item, widthMeters: Math.max(0.1, item.widthMeters - 0.1) }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">عرض -10 سم</Text></Pressable>
                  <Pressable onPress={() => updateFurniture(item => ({ ...item, depthMeters: Math.min(20, item.depthMeters + 0.1) }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">عمق +10 سم</Text></Pressable>
                  <Pressable onPress={() => updateFurniture(item => ({ ...item, depthMeters: Math.max(0.1, item.depthMeters - 0.1) }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">عمق -10 سم</Text></Pressable>
                  <Pressable onPress={() => updateFurniture(() => null)} className="rounded-lg bg-[#8b3b3b] px-3 py-3"><Text className="text-xs font-bold text-white">حذف</Text></Pressable>
                </View>
              </>
            ) : selectedSystem ? (<><Text className="mb-2 text-xs font-bold text-[#8fe0d2]">الرمز المحدد: {SYSTEM_LABEL[selectedSystem.kind]}</Text><View className="flex-row flex-wrap gap-2"><Pressable onPress={()=>moveSelectedSystem(0,-GRID_STEP_METERS)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">أعلى</Text></Pressable><Pressable onPress={()=>moveSelectedSystem(0,GRID_STEP_METERS)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">أسفل</Text></Pressable><Pressable onPress={()=>moveSelectedSystem(-GRID_STEP_METERS,0)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">يسار</Text></Pressable><Pressable onPress={()=>moveSelectedSystem(GRID_STEP_METERS,0)} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">يمين</Text></Pressable><Pressable onPress={()=>updateSelectedSystem(item=>({...item,rotationDegrees:(item.rotationDegrees+15)%360}))} className="rounded-lg bg-[#6d5aa6] px-3 py-3"><Text className="text-xs text-white">تدوير 15°</Text></Pressable><Pressable onPress={()=>updateSelectedSystem(()=>null)} className="rounded-lg bg-[#8b3b3b] px-3 py-3"><Text className="text-xs text-white">حذف الرمز</Text></Pressable></View></> ) : selectedDimension ? (
              <>
                <Text className="mb-2 text-xs font-bold text-[#9ecbd2]">البُعد المحدد • {Math.hypot(selectedDimension.end.x - selectedDimension.start.x, selectedDimension.end.y - selectedDimension.start.y).toFixed(2)} م</Text>
                <View className="flex-row flex-wrap gap-2">
                  <Pressable onPress={() => updateDimension(item => ({ ...item, offsetMeters: item.offsetMeters + 0.05 }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">إبعاد +5 سم</Text></Pressable>
                  <Pressable onPress={() => updateDimension(item => ({ ...item, offsetMeters: Math.max(0, item.offsetMeters - 0.05) }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">تقريب -5 سم</Text></Pressable>
                  <Pressable onPress={() => updateDimension(item => ({ ...item, label: `${Math.hypot(item.end.x - item.start.x, item.end.y - item.start.y).toFixed(2)} m` }))} className="rounded-lg bg-[#34465d] px-3 py-3"><Text className="text-xs text-white">إعادة حساب النص</Text></Pressable>
                  <Pressable onPress={() => updateDimension(() => null)} className="rounded-lg bg-[#8b3b3b] px-3 py-3"><Text className="text-xs font-bold text-white">حذف البُعد</Text></Pressable>
                </View>
              </>
            ) : selectedWall ? (
              <>
                <Text className="mb-2 text-xs font-bold text-[#9ecbd2]">الجدار المحدد • الطول الحالي {wallLength(selectedWall).toFixed(2)} م</Text>
                <View className="flex-row items-center gap-2">
                  <TextInput
                    value={lengthInput}
                    onChangeText={setLengthInput}
                    keyboardType="decimal-pad"
                    placeholder="الطول بالمتر"
                    placeholderTextColor="#718096"
                    selectTextOnFocus
                    className="flex-1 rounded-lg border border-[#34465d] bg-[#0b1420] px-3 py-2 text-base font-bold text-[#eef2f7]"
                  />
                  <Pressable onPress={applyWallLength} disabled={saving} className="rounded-lg bg-[#e8b04b] px-4 py-3 disabled:opacity-50">
                    <Text className="text-xs font-bold text-[#101722]">تطبيق الطول</Text>
                  </Pressable>
                </View>
                <Text className="mt-2 text-[10px] leading-4 text-[#8b9bb0]">يتم تمديد أو تقصير الجدار مع الحفاظ على اتجاهه ونقطة بدايته.</Text>
              </>
            ) : (
              <Text className="text-center text-xs text-[#9ecbd2]">اضغط على أحد الجدران داخل المخطط لتحديده وتعديل طوله.</Text>
            )}
          </View>
        ) : null}

        <View className="mb-2 flex-row gap-2">
          <Pressable onPress={undo} disabled={!undoStack.length || saving} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3 opacity-100 disabled:opacity-40">
            <Ionicons name="arrow-undo" size={17} color={COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">تراجع</Text>
          </Pressable>
          <Pressable onPress={redo} disabled={!redoStack.length || saving} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3 disabled:opacity-40">
            <Ionicons name="arrow-redo" size={17} color={COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">إعادة</Text>
          </Pressable>
          <Pressable onPress={() => setPendingPoint(null)} disabled={!pendingPoint} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3 disabled:opacity-40">
            <Ionicons name="close-circle-outline" size={17} color={COLORS.text} />
            <Text className="text-xs font-bold text-[#eef2f7]">إلغاء نقطة البداية</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => router.push({ pathname: "/openings", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="mb-2 flex-row items-center justify-center gap-2 rounded-xl border border-[#e8b04b66] bg-[#e8b04b18] p-3">
          <Ionicons name="grid-outline" size={17} color={COLORS.gold} />
          <Text className="text-xs font-bold text-[#e8b04b]">إضافة الأبواب والنوافذ</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: "/rooms", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="mb-2 flex-row items-center justify-center gap-2 rounded-xl border border-[#35d0e655] bg-[#35d0e611] p-3">
          <Ionicons name="home-outline" size={17} color={COLORS.cyan} />
          <Text className="text-xs font-bold text-[#35d0e6]">إدارة الغرف ومساحاتها</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: "/3d", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="mb-2 flex-row items-center justify-center gap-2 rounded-xl border border-[#35d0e655] bg-[#10202a] p-3">
          <Ionicons name="cube-outline" size={17} color={COLORS.cyan} />
          <Text className="text-xs font-bold text-[#35d0e6]">معاينة ثلاثية الأبعاد</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: "/systems", params: { projectId: activeProjectId, floorId: activeFloorId } })} className="mb-2 flex-row items-center justify-center gap-2 rounded-xl border border-[#a78bfa66] bg-[#17152a] p-3">
          <Ionicons name="git-network-outline" size={17} color="#c4b5fd" />
          <Text className="text-xs font-bold text-[#c4b5fd]">توزيع الكهرباء والسباكة</Text>
        </Pressable>
        <View className="rounded-xl border border-[#35d0e633] bg-[#10202a] px-3 py-2">
          <Text className="text-center text-xs leading-5 text-[#9ecbd2]">{mode === "draw" ? "طريقة الرسم: اضغط نقطة البداية ثم نقطة النهاية. الالتقاط تلقائي كل 25 سم." : mode === "furniture" ? "اختر عنصرًا من المكتبة ثم اضغط على المخطط لإضافته. استخدم وضع التحديد لتدويره وتعديل مقاسه أو حذفه." : mode === "dimension" ? "اضغط نقطتين لإنشاء بُعد يدوي بينهما. القياس بالمتر ويحفظ مع الطابق." : mode === "system" ? "اختر رمزًا ثم المس المخطط لوضعه. في وضع التحديد اختره لتحريكه أو تدويره أو حذفه." : "وضع التحديد: اضغط على الأثاث أو رموز الأنظمة لتحريكها أو اختر جدارًا أو بُعدًا لتعديله."} الأبعاد محفوظة بالمتر.</Text>
        </View>
      </View>
    </View>
  );
}
