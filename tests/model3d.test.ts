import { describe, expect, it } from "vitest";
import { buildModel3D } from "../lib/model3d";
import type { WallSegment } from "../lib/drawings";
import type { WallOpening } from "../lib/openings";
import type { FurnitureElement } from "../lib/furniture";
import type { PlanSystemElement, PlanSystemRoute } from "../lib/systems";

const wall: WallSegment = {
  id: "wall-a",
  start: { x: 0, y: 0 },
  end: { x: 4, y: 0 },
};
const door: WallOpening = {
  id: "door-a", wallId: "wall-a", kind: "door",
  offsetMeters: 1, widthMeters: 1, heightMeters: 2.1,
  sillHeightMeters: 0, createdAt: new Date(0).toISOString(),
};
const windowOpening: WallOpening = {
  id: "window-a", wallId: "wall-a", kind: "window",
  offsetMeters: 2.5, widthMeters: 1, heightMeters: 1.2,
  sillHeightMeters: 0.9, createdAt: new Date(0).toISOString(),
};
const sofa: FurnitureElement = {
  id: "sofa-a", type: "sofa-2", name: "كنبة ثنائية",
  x: 2, y: 2, widthMeters: 1.8, depthMeters: 0.85,
  rotationDegrees: 30, color: "#8b9bb0", createdAt: new Date(0).toISOString(),
};

describe("buildModel3D", () => {
  it("creates a wall solid with the requested default dimensions", () => {
    const model = buildModel3D({ walls: [wall], openings: [], furniture: [] });
    expect(model.wallHeightMeters).toBe(2.8);
    expect(model.wallThicknessMeters).toBe(0.15);
    expect(model.faces.length).toBe(7);
    expect(model.bounds.maxZ).toBe(2.8);
  });

  it("splits wall geometry around door and window openings", () => {
    const model = buildModel3D({ walls: [wall], openings: [door, windowOpening], furniture: [] });
    expect(model.faces.length).toBeGreaterThan(6);
    expect(model.faces.some(face => face.id.includes("wall-wall-a"))).toBe(true);
    expect(model.bounds.maxZ).toBe(2.8);
  });

  it("adds rotated furniture geometry at the floor elevation", () => {
    const model = buildModel3D({
      walls: [], openings: [], furniture: [sofa], floorElevationMeters: 3.2,
    });
    expect(model.faces).toHaveLength(7);
    expect(model.bounds.minZ).toBeCloseTo(3.19);
    expect(model.bounds.maxZ).toBeCloseTo(4.02);
  });

  it("adds color-coded electrical and plumbing markers to the 3D scene", () => {
    const systems: PlanSystemElement[] = [
      { id: "light-1", system: "electrical", kind: "light", x: 1, y: 1, rotationDegrees: 0, label: "إنارة", createdAt: new Date(0).toISOString() },
      { id: "sink-1", system: "plumbing", kind: "sink", x: 2, y: 1, rotationDegrees: 90, label: "مغسلة", createdAt: new Date(0).toISOString() },
    ];
    const model = buildModel3D({ walls: [], openings: [], furniture: [], systems, floorElevationMeters: 2 });
    const markers = model.faces.filter(face => face.kind === "system");
    expect(markers).toHaveLength(12);
    expect(markers.some(face => face.color === "#e8b04b")).toBe(true);
    expect(markers.some(face => face.color === "#35d0e6")).toBe(true);
    expect(model.bounds.minZ).toBeCloseTo(1.99);
    expect(model.bounds.maxZ).toBeCloseTo(2.14);
  });

  it("renders electrical and plumbing route segments as distinct 3D ribbons", () => {
    const systemRoutes: PlanSystemRoute[] = [
      { id: "er1", system: "electrical", kind: "lighting", fromElementId: "a", toElementId: "b", points: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }], label: "Lighting", createdAt: new Date(0).toISOString() },
      { id: "pr1", system: "plumbing", kind: "cold-water", fromElementId: "c", toElementId: "d", points: [{ x: 0, y: 1 }, { x: 2, y: 1 }], label: "Cold water", createdAt: new Date(0).toISOString() },
    ];
    const model = buildModel3D({ walls: [], openings: [], furniture: [], systemRoutes, floorElevationMeters: 2 });
    const routes = model.faces.filter(face => face.kind === "route");
    expect(routes).toHaveLength(18);
    expect(routes.some(face => face.color === "#f5c451")).toBe(true);
    expect(routes.some(face => face.color === "#54c7b5")).toBe(true);
    expect(model.bounds.maxZ).toBeCloseTo(2.245);
  });

  it("ignores openings that belong to other walls", () => {
    const model = buildModel3D({ walls: [wall], openings: [{ ...door, wallId: "other" }], furniture: [] });
    expect(model.faces).toHaveLength(7);
  });
  it("supports adjustable wall height and thickness", () => {
    const model = buildModel3D({ walls: [wall], openings: [], furniture: [], wallHeightMeters: 3.4, wallThicknessMeters: 0.24 });
    expect(model.wallHeightMeters).toBe(3.4);
    expect(model.wallThicknessMeters).toBe(0.24);
    expect(model.bounds.maxZ).toBe(3.4);
  });

  it("adds a floor slab around the generated model at the floor elevation", () => {
    const model = buildModel3D({ walls: [wall], openings: [], furniture: [], floorElevationMeters: 1.5 });
    const floor = model.faces.find(face => face.kind === "floor");
    expect(floor).toBeDefined();
    expect(floor?.points).toHaveLength(4);
    expect(floor?.points.every(point => point.z === 1.49)).toBe(true);
    expect(model.bounds.minX).toBeCloseTo(-0.35);
    expect(model.bounds.maxX).toBeCloseTo(4.35);
  });

  it("clamps preview wall dimensions to supported bounds", () => {
    const model = buildModel3D({ walls: [wall], openings: [], furniture: [], wallHeightMeters: 12, wallThicknessMeters: 0.01 });
    expect(model.wallHeightMeters).toBe(5);
    expect(model.wallThicknessMeters).toBe(0.08);
  });

});
