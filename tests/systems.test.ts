import { describe, expect, it } from "vitest";
import {
  countSystemElements,
  calculateRouteLength,
  routeKindSystem,
  validateSystemRoute,
  syncRoutesWithElementUpdate,
  removeRoutesForElement,
  analyzeUtilityPlan,
  systemForKind,
  validateSystemElement,
  type PlanSystemElement,
} from "../lib/systems";

const element = (overrides: Partial<Omit<PlanSystemElement, "id" | "createdAt">> = {}) => ({
  system: "electrical" as const,
  kind: "light" as const,
  x: 2.5,
  y: 1.25,
  rotationDegrees: 90,
  label: "",
  ...overrides,
});

describe("building system plan elements", () => {
  it("maps electrical and plumbing symbols to their correct systems", () => {
    expect(systemForKind("light")).toBe("electrical");
    expect(systemForKind("distribution-board")).toBe("electrical");
    expect(systemForKind("sink")).toBe("plumbing");
    expect(systemForKind("floor-drain")).toBe("plumbing");
  });

  it("accepts valid metric coordinates and rotation", () => {
    expect(validateSystemElement(element())).toBeNull();
    expect(validateSystemElement(element({ x: -12.75, y: 30.2, rotationDegrees: 359 }))).toBeNull();
  });

  it("rejects mismatched system categories and invalid coordinates", () => {
    expect(validateSystemElement(element({ kind: "sink" }))).toContain("لا يتوافق");
    expect(validateSystemElement(element({ x: Number.NaN }))).toContain("إحداثيات");
    expect(validateSystemElement(element({ y: 1001 }))).toContain("إحداثيات");
    expect(validateSystemElement(element({ rotationDegrees: 360 }))).toContain("زاوية");
    expect(validateSystemElement(element({ label: "x".repeat(41) }))).toContain("40");
  });

  it("counts only elements belonging to the requested system", () => {
    const elements: PlanSystemElement[] = [
      { ...element(), id: "e1", createdAt: "2026-01-01" },
      { ...element({ kind: "outlet" }), id: "e2", createdAt: "2026-01-01" },
      { ...element({ system: "plumbing", kind: "toilet" }), id: "p1", createdAt: "2026-01-01" },
    ];
    expect(countSystemElements(elements, "electrical")).toBe(2);
    expect(countSystemElements(elements, "plumbing")).toBe(1);
  });
});


describe("utility route geometry", () => {
  const route = (overrides: Partial<Parameters<typeof validateSystemRoute>[0]> = {}) => ({
    system: "electrical" as const,
    kind: "lighting" as const,
    fromElementId: "a",
    toElementId: "b",
    points: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }],
    label: "",
    ...overrides,
  });

  it("calculates polyline length including bends", () => {
    expect(calculateRouteLength([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])).toBe(7);
  });

  it("maps route types to the correct utility system", () => {
    expect(routeKindSystem("lighting")).toBe("electrical");
    expect(routeKindSystem("power")).toBe("electrical");
    expect(routeKindSystem("cold-water")).toBe("plumbing");
    expect(routeKindSystem("drainage")).toBe("plumbing");
  });

  it("accepts valid routes and rejects invalid endpoints, points and systems", () => {
    expect(validateSystemRoute(route())).toBeNull();
    expect(validateSystemRoute(route({ toElementId: "a" }))).toContain("مختلفتين");
    expect(validateSystemRoute(route({ system: "plumbing" }))).toContain("لا يتوافق");
    expect(validateSystemRoute(route({ points: [{ x: 0, y: 0 }] }))).toContain("نقطتين");
    expect(validateSystemRoute(route({ points: [{ x: 0, y: 0 }, { x: Number.NaN, y: 1 }] }))).toContain("إحداثيات");
    expect(validateSystemRoute(route({ points: [{ x: 1, y: 1 }, { x: 1, y: 1 }] }))).toContain("أكبر من صفر");
  });
});


describe("utility system editing and plan audit", () => {
  const elements: PlanSystemElement[] = [
    { ...element({ x: 1, y: 2 }), id: "a", createdAt: "2026-01-01" },
    { ...element({ kind: "outlet", x: 5, y: 2 }), id: "b", createdAt: "2026-01-01" },
    { ...element({ system: "plumbing", kind: "sink", x: 0, y: 4 }), id: "p1", createdAt: "2026-01-01" },
  ];
  const routes = [{
    id: "r1", system: "electrical" as const, kind: "lighting" as const,
    fromElementId: "a", toElementId: "b",
    points: [{ x: 1, y: 2 }, { x: 3, y: 3 }, { x: 5, y: 2 }],
    label: "Main", createdAt: "2026-01-01",
  }];

  it("moves route endpoints when a connected system element is edited", () => {
    const updated = syncRoutesWithElementUpdate(routes, "a", { x: 2.5, y: 4, system: "electrical" });
    expect(updated[0].points[0]).toEqual({ x: 2.5, y: 4 });
    expect(updated[0].points[2]).toEqual({ x: 5, y: 2 });
    expect(updated[0].points[1]).toEqual({ x: 3, y: 3 });
  });

  it("removes routes connected to a deleted element but preserves unrelated routes", () => {
    const plumbingRoute = { ...routes[0], id: "r2", system: "plumbing" as const, kind: "cold-water" as const, fromElementId: "p1", toElementId: "p2" };
    expect(removeRoutesForElement([...routes, plumbingRoute], "a").map(route => route.id)).toEqual(["r2"]);
  });

  it("summarizes item counts and route lengths without reporting valid connections", () => {
    const audit = analyzeUtilityPlan(elements, routes);
    expect(audit.elementCounts.light).toBe(1);
    expect(audit.elementCounts.outlet).toBe(1);
    expect(audit.routeCounts.lighting).toBe(1);
    expect(audit.totalRouteLengthMeters.electrical).toBeCloseTo(Math.sqrt(13) + Math.sqrt(13));
    expect(audit.issues).toEqual([]);
  });

  it("detects duplicate routes even when the duplicate is drawn in reverse", () => {
    const reversed = { ...routes[0], id: "r-reversed", fromElementId: "b", toElementId: "a", points: [...routes[0].points].reverse() };
    const audit = analyzeUtilityPlan(elements, [routes[0], reversed]);
    expect(audit.issues.some(issue => issue.code === "duplicate-route" && issue.routeId === "r-reversed")).toBe(true);
  });

  it("reports missing endpoints and route endpoint drift", () => {
    const missing = { ...routes[0], id: "missing", toElementId: "gone" };
    const drift = { ...routes[0], id: "drift", points: [{ x: 9, y: 9 }, { x: 5, y: 2 }] };
    const audit = analyzeUtilityPlan(elements, [missing, drift]);
    expect(audit.issues.map(issue => issue.code)).toContain("missing-endpoint");
    expect(audit.issues.map(issue => issue.code)).toContain("endpoint-drift");
  });
});

