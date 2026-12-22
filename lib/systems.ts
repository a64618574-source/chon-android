import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY_PREFIX = "@archon/systems/v1/";

export type UtilitySystem = "electrical" | "plumbing";
export type SystemElementKind =
  | "light" | "outlet" | "switch" | "distribution-board"
  | "sink" | "toilet" | "shower" | "floor-drain" | "water-heater";

export type PlanSystemElement = {
  id: string;
  system: UtilitySystem;
  kind: SystemElementKind;
  x: number;
  y: number;
  rotationDegrees: number;
  label: string;
  createdAt: string;
};

const ELECTRICAL_KINDS: SystemElementKind[] = ["light", "outlet", "switch", "distribution-board"];
const PLUMBING_KINDS: SystemElementKind[] = ["sink", "toilet", "shower", "floor-drain", "water-heater"];

export function systemForKind(kind: SystemElementKind): UtilitySystem {
  if (ELECTRICAL_KINDS.includes(kind)) return "electrical";
  if (PLUMBING_KINDS.includes(kind)) return "plumbing";
  throw new Error("نوع العنصر غير معروف.");
}

export function validateSystemElement(element: Omit<PlanSystemElement, "id" | "createdAt">): string | null {
  if (systemForKind(element.kind) !== element.system) return "نوع العنصر لا يتوافق مع النظام المحدد.";
  if (!Number.isFinite(element.x) || !Number.isFinite(element.y) || Math.abs(element.x) > 1000 || Math.abs(element.y) > 1000) {
    return "إحداثيات العنصر يجب أن تكون أرقامًا بين -1000 و1000 متر.";
  }
  if (!Number.isFinite(element.rotationDegrees) || element.rotationDegrees < 0 || element.rotationDegrees >= 360) {
    return "زاوية الدوران يجب أن تكون بين 0 و359 درجة.";
  }
  if (element.label.trim().length > 40) return "اسم العنصر يجب ألا يتجاوز 40 حرفًا.";
  return null;
}

function storageKey(projectId: string, floorId = "ground") {
  return floorId === "ground" ? `${KEY_PREFIX}${projectId}` : `${KEY_PREFIX}${projectId}/${floorId}`;
}

export async function getProjectSystems(projectId: string, floorId = "ground"): Promise<PlanSystemElement[]> {
  const raw = await AsyncStorage.getItem(storageKey(projectId, floorId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("بيانات أنظمة المبنى المحفوظة غير صالحة.");
  return parsed as PlanSystemElement[];
}

export async function saveProjectSystems(projectId: string, elements: PlanSystemElement[], floorId = "ground"): Promise<void> {
  if (!projectId.trim()) throw new Error("لم يتم تحديد المشروع.");
  for (const item of elements) {
    const issue = validateSystemElement(item);
    if (issue) throw new Error(issue);
    if (!item.id || !item.createdAt) throw new Error("بيانات أحد عناصر الأنظمة غير مكتملة.");
  }
  await AsyncStorage.setItem(storageKey(projectId, floorId), JSON.stringify(elements));
}

export async function addProjectSystemElement(
  projectId: string,
  floorId: string,
  element: Omit<PlanSystemElement, "id" | "createdAt">,
): Promise<PlanSystemElement[]> {
  const issue = validateSystemElement(element);
  if (issue) throw new Error(issue);
  const current = await getProjectSystems(projectId, floorId);
  const next: PlanSystemElement[] = [
    ...current,
    { ...element, id: `system-${Date.now().toString(36)}-${current.length}`, createdAt: new Date().toISOString() },
  ];
  await saveProjectSystems(projectId, next, floorId);
  return next;
}

export function syncRoutesWithElementUpdate(
  routes: PlanSystemRoute[],
  elementId: string,
  updatedElement: Pick<PlanSystemElement, "x" | "y" | "system">,
): PlanSystemRoute[] {
  return routes.map(route => {
    if (route.system !== updatedElement.system) return route;
    const points = route.points.map(point => ({ ...point }));
    if (route.fromElementId === elementId) points[0] = { x: updatedElement.x, y: updatedElement.y };
    if (route.toElementId === elementId) points[points.length - 1] = { x: updatedElement.x, y: updatedElement.y };
    return { ...route, points };
  });
}

export function removeRoutesForElement(routes: PlanSystemRoute[], elementId: string): PlanSystemRoute[] {
  return routes.filter(route => route.fromElementId !== elementId && route.toElementId !== elementId);
}

export async function updateProjectSystemElement(
  projectId: string,
  floorId: string,
  id: string,
  updates: Omit<PlanSystemElement, "id" | "createdAt">,
): Promise<PlanSystemElement[]> {
  const current = await getProjectSystems(projectId, floorId);
  const existing = current.find(item => item.id === id);
  if (!existing) throw new Error("العنصر المطلوب تعديله غير موجود.");
  const issue = validateSystemElement(updates);
  if (issue) throw new Error(issue);
  if (updates.system !== existing.system) throw new Error("لا يمكن نقل العنصر إلى نظام مختلف أثناء التعديل.");
  const next = current.map(item => item.id === id ? { ...item, ...updates } : item);
  const routes = await getProjectSystemRoutes(projectId, floorId);
  const syncedRoutes = syncRoutesWithElementUpdate(routes, id, updates);
  for (const route of syncedRoutes) {
    const routeIssue = validateSystemRoute(route);
    if (routeIssue) throw new Error(routeIssue);
  }
  await saveProjectSystems(projectId, next, floorId);
  await saveProjectSystemRoutes(projectId, syncedRoutes, floorId);
  return next;
}

export async function removeProjectSystemElement(projectId: string, floorId: string, id: string): Promise<PlanSystemElement[]> {
  const current = await getProjectSystems(projectId, floorId);
  const next = current.filter(item => item.id !== id);
  const routes = await getProjectSystemRoutes(projectId, floorId);
  await saveProjectSystemRoutes(projectId, removeRoutesForElement(routes, id), floorId);
  await saveProjectSystems(projectId, next, floorId);
  return next;
}

export function countSystemElements(elements: PlanSystemElement[], system: UtilitySystem): number {
  return elements.filter(item => item.system === system).length;
}

export type UtilityRouteKind = "power" | "lighting" | "cold-water" | "hot-water" | "drainage";
export type RoutePoint = { x: number; y: number };
export type PlanSystemRoute = {
  id: string;
  system: UtilitySystem;
  kind: UtilityRouteKind;
  fromElementId: string;
  toElementId: string;
  points: RoutePoint[];
  label: string;
  createdAt: string;
};

const ROUTE_KEY_PREFIX = "@archon/system-routes/v1/";

export function routeKindSystem(kind: UtilityRouteKind): UtilitySystem {
  return kind === "power" || kind === "lighting" ? "electrical" : "plumbing";
}

export function calculateRouteLength(points: RoutePoint[]): number {
  return points.slice(1).reduce((sum, point, index) =>
    sum + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
}

export function validateSystemRoute(route: Omit<PlanSystemRoute, "id" | "createdAt">): string | null {
  if (routeKindSystem(route.kind) !== route.system) return "نوع المسار لا يتوافق مع النظام المحدد.";
  if (!route.fromElementId || !route.toElementId || route.fromElementId === route.toElementId) {
    return "اختر نقطتي بداية ونهاية مختلفتين للمسار.";
  }
  if (route.points.length < 2 || route.points.length > 100) return "يجب أن يحتوي المسار على نقطتين إلى 100 نقطة.";
  if (route.points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y) || Math.abs(point.x) > 1000 || Math.abs(point.y) > 1000)) {
    return "إحداثيات المسار غير صالحة أو خارج نطاق المخطط.";
  }
  if (calculateRouteLength(route.points) <= 0) return "طول المسار يجب أن يكون أكبر من صفر.";
  if (route.label.trim().length > 40) return "اسم المسار يجب ألا يتجاوز 40 حرفًا.";
  return null;
}

function routeStorageKey(projectId: string, floorId = "ground") {
  return floorId === "ground" ? `${ROUTE_KEY_PREFIX}${projectId}` : `${ROUTE_KEY_PREFIX}${projectId}/${floorId}`;
}

export async function getProjectSystemRoutes(projectId: string, floorId = "ground"): Promise<PlanSystemRoute[]> {
  const raw = await AsyncStorage.getItem(routeStorageKey(projectId, floorId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("بيانات مسارات الأنظمة المحفوظة غير صالحة.");
  return parsed as PlanSystemRoute[];
}

export async function saveProjectSystemRoutes(projectId: string, routes: PlanSystemRoute[], floorId = "ground"): Promise<void> {
  if (!projectId.trim()) throw new Error("لم يتم تحديد المشروع.");
  const elements = await getProjectSystems(projectId, floorId);
  const byId = new Map(elements.map(item => [item.id, item]));
  for (const route of routes) {
    const issue = validateSystemRoute(route);
    if (issue) throw new Error(issue);
    const from = byId.get(route.fromElementId);
    const to = byId.get(route.toElementId);
    if (!from || !to || from.system !== route.system || to.system !== route.system) {
      throw new Error("نقطتا المسار يجب أن تكونا موجودتين ومن نفس النظام في الطابق نفسه.");
    }
    const first = route.points[0];
    const last = route.points[route.points.length - 1];
    if (!first || !last || Math.hypot(first.x - from.x, first.y - from.y) > 0.05 || Math.hypot(last.x - to.x, last.y - to.y) > 0.05) {
      throw new Error("بداية المسار ونهايته يجب أن تتطابقا مع موقعي العنصرين المرتبطين بهما.");
    }
    if (!route.id || !route.createdAt) throw new Error("بيانات أحد المسارات غير مكتملة.");
  }
  await AsyncStorage.setItem(routeStorageKey(projectId, floorId), JSON.stringify(routes));
}

export async function addProjectSystemRoute(
  projectId: string,
  floorId: string,
  input: Omit<PlanSystemRoute, "id" | "createdAt" | "points"> & { waypoints?: RoutePoint[] },
): Promise<PlanSystemRoute[]> {
  const elements = await getProjectSystems(projectId, floorId);
  const from = elements.find(item => item.id === input.fromElementId);
  const to = elements.find(item => item.id === input.toElementId);
  if (!from || !to || from.system !== input.system || to.system !== input.system) {
    throw new Error("اختر نقطتي بداية ونهاية موجودتين ومن نفس النظام.");
  }
  const points = [{ x: from.x, y: from.y }, ...(input.waypoints ?? []), { x: to.x, y: to.y }];
  const route = {
    system: input.system, kind: input.kind, fromElementId: input.fromElementId,
    toElementId: input.toElementId, points, label: input.label,
  };
  const issue = validateSystemRoute(route);
  if (issue) throw new Error(issue);
  const current = await getProjectSystemRoutes(projectId, floorId);
  const next = [...current, {
    ...route, id: `route-${Date.now().toString(36)}-${current.length}`,
    createdAt: new Date().toISOString(),
  }];
  await saveProjectSystemRoutes(projectId, next, floorId);
  return next;
}

export async function updateProjectSystemRoute(
  projectId: string,
  floorId: string,
  id: string,
  input: Omit<PlanSystemRoute, "id" | "createdAt" | "points"> & { waypoints?: RoutePoint[] },
): Promise<PlanSystemRoute[]> {
  const elements = await getProjectSystems(projectId, floorId);
  const from = elements.find(item => item.id === input.fromElementId);
  const to = elements.find(item => item.id === input.toElementId);
  if (!from || !to || from.system !== input.system || to.system !== input.system) {
    throw new Error("اختر نقطتي بداية ونهاية موجودتين ومن نفس النظام.");
  }
  const current = await getProjectSystemRoutes(projectId, floorId);
  if (!current.some(route => route.id === id)) throw new Error("المسار المطلوب تعديله غير موجود.");
  const points = [{ x: from.x, y: from.y }, ...(input.waypoints ?? []), { x: to.x, y: to.y }];
  const candidate = { ...input, points };
  const issue = validateSystemRoute(candidate);
  if (issue) throw new Error(issue);
  const next = current.map(route => route.id === id ? { ...route, ...candidate } : route);
  await saveProjectSystemRoutes(projectId, next, floorId);
  return next;
}

export type UtilityPlanIssue = {
  code: "missing-endpoint" | "wrong-system" | "invalid-geometry" | "endpoint-drift" | "duplicate-route";
  routeId: string;
  message: string;
};

export type UtilityPlanAudit = {
  elementCounts: Record<SystemElementKind, number>;
  routeCounts: Record<UtilityRouteKind, number>;
  totalRouteLengthMeters: Record<UtilitySystem, number>;
  issues: UtilityPlanIssue[];
};

export function analyzeUtilityPlan(elements: PlanSystemElement[], routes: PlanSystemRoute[]): UtilityPlanAudit {
  const elementKinds: SystemElementKind[] = ["light", "outlet", "switch", "distribution-board", "sink", "toilet", "shower", "floor-drain", "water-heater"];
  const routeKinds: UtilityRouteKind[] = ["power", "lighting", "cold-water", "hot-water", "drainage"];
  const elementCounts = Object.fromEntries(elementKinds.map(kind => [kind, elements.filter(item => item.kind === kind).length])) as Record<SystemElementKind, number>;
  const routeCounts = Object.fromEntries(routeKinds.map(kind => [kind, routes.filter(route => route.kind === kind).length])) as Record<UtilityRouteKind, number>;
  const totalRouteLengthMeters: Record<UtilitySystem, number> = { electrical: 0, plumbing: 0 };
  const issues: UtilityPlanIssue[] = [];
  const byId = new Map(elements.map(item => [item.id, item]));
  const signatures = new Map<string, string>();

  for (const route of routes) {
    totalRouteLengthMeters[route.system] += calculateRouteLength(route.points);
    const from = byId.get(route.fromElementId);
    const to = byId.get(route.toElementId);
    if (!from || !to) {
      issues.push({ code: "missing-endpoint", routeId: route.id, message: "المسار مرتبط بعنصر غير موجود." });
      continue;
    }
    if (from.system !== route.system || to.system !== route.system || routeKindSystem(route.kind) !== route.system) {
      issues.push({ code: "wrong-system", routeId: route.id, message: "نوع المسار أو نقاطه لا تتوافق مع النظام." });
      continue;
    }
    if (route.points.length < 2 || route.points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y)) || calculateRouteLength(route.points) <= 0) {
      issues.push({ code: "invalid-geometry", routeId: route.id, message: "هندسة المسار غير صالحة أو طوله يساوي صفرًا." });
      continue;
    }
    const first = route.points[0];
    const last = route.points[route.points.length - 1];
    if (Math.hypot(first.x - from.x, first.y - from.y) > 0.05 || Math.hypot(last.x - to.x, last.y - to.y) > 0.05) {
      issues.push({ code: "endpoint-drift", routeId: route.id, message: "بداية المسار أو نهايته لا تطابق موقع عنصر النظام." });
    }
    const forward = route.points.map(point => `${point.x.toFixed(3)},${point.y.toFixed(3)}`).join(";");
    const reverse = [...route.points].reverse().map(point => `${point.x.toFixed(3)},${point.y.toFixed(3)}`).join(";");
    const signature = `${route.system}|${route.kind}|${forward < reverse ? forward : reverse}`;
    const previous = signatures.get(signature);
    if (previous) issues.push({ code: "duplicate-route", routeId: route.id, message: `قد يكون المسار مكررًا للمسار ${previous}.` });
    else signatures.set(signature, route.id);
  }
  return { elementCounts, routeCounts, totalRouteLengthMeters, issues };
}

export async function removeProjectSystemRoute(projectId: string, floorId: string, id: string): Promise<PlanSystemRoute[]> {
  const current = await getProjectSystemRoutes(projectId, floorId);
  const next = current.filter(route => route.id !== id);
  await saveProjectSystemRoutes(projectId, next, floorId);
  return next;
}
