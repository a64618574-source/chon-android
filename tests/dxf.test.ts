import { describe, expect, it } from "vitest";
import { buildPlanDxf } from "../lib/dxf";
import type { WallSegment } from "../lib/drawings";
import type { WallOpening } from "../lib/openings";
import type { FurnitureElement } from "../lib/furniture";
import type { PlanDimension } from "../lib/dimensions";
import type { PlanSystemElement, PlanSystemRoute } from "../lib/systems";

const wall: WallSegment = { id: "w1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 } };
const door: WallOpening = {
  id: "d1", wallId: "w1", kind: "door", offsetMeters: 1, widthMeters: 0.9,
  heightMeters: 2.1, sillHeightMeters: 0, createdAt: new Date(0).toISOString(),
};
const sofa: FurnitureElement = {
  id: "f1", type: "sofa-2", name: "Sofa", x: 2, y: 1, widthMeters: 1.8,
  depthMeters: 0.8, rotationDegrees: 30, color: "#8899aa", createdAt: new Date(0).toISOString(),
};
const dimension: PlanDimension = {
  id: "m1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, offsetMeters: 0.35,
  label: "4.00 m", createdAt: new Date(0).toISOString(),
};
const systems: PlanSystemElement[] = [
  { id: "e1", system: "electrical", kind: "light", x: 1, y: 1, rotationDegrees: 0, label: "L1", createdAt: new Date(0).toISOString() },
  { id: "p1", system: "plumbing", kind: "sink", x: 3, y: 1, rotationDegrees: 90, label: "S1", createdAt: new Date(0).toISOString() },
];

const systemRoutes: PlanSystemRoute[] = [{ id: "r1", system: "electrical", kind: "lighting", fromElementId: "e1", toElementId: "e2", points: [{ x: 1, y: 1 }, { x: 2, y: 1.5 }, { x: 3, y: 1 }], label: "Lighting", createdAt: new Date(0).toISOString() }];

describe("buildPlanDxf", () => {
  it("writes a DXF 2000 document with metric units and all plan layers", () => {
    const output = buildPlanDxf({ walls: [wall], openings: [door], furniture: [sofa], dimensions: [dimension], drawingName: "Ground Floor" });
    expect(output).toContain("AC1015");
    expect(output).toContain("$INSUNITS\n70\n6");
    for (const layer of ["WALLS", "DOORS", "WINDOWS", "FURNITURE", "DIMENSIONS", "ELECTRICAL", "PLUMBING"]) {
      expect(output).toContain(`2\n${layer}\n`);
    }
    expect(output.endsWith("0\nEOF\n")).toBe(true);
  });

  it("exports wall, opening, furniture and dimension entities", () => {
    const output = buildPlanDxf({ walls: [wall], openings: [door], furniture: [sofa], dimensions: [dimension] });
    expect(output.match(/0\nLINE\n/g)?.length).toBeGreaterThanOrEqual(9);
    expect(output).toContain("0\nLINE\n8\nWALLS\n10\n0.0000\n20\n0.0000\n30\n0\n11\n1.0000");
    expect(output).toContain("0\nLINE\n8\nWALLS\n10\n1.9000\n20\n0.0000\n30\n0\n11\n4.0000");
    expect(output).toContain("Sofa");
    expect(output).toContain("4.00 m");
  });

  it("exports utility route segments, bend markers, labels and dedicated layers", () => {
    const output = buildPlanDxf({ walls: [], openings: [], furniture: [], dimensions: [], systemRoutes });
    expect(output).toContain("2\nELECTRICAL_ROUTES\n");
    expect(output).toContain("2\nPLUMBING_ROUTES\n");
    expect(output).toContain("0\nLINE\n8\nELECTRICAL_ROUTES\n");
    expect(output).toContain("0\nCIRCLE\n8\nELECTRICAL_ROUTES\n");
    expect(output).toContain("Lighting");
    expect(output).toContain("2.24m");
  });

  it("escapes non-ASCII labels and ignores orphan openings", () => {
    const output = buildPlanDxf({
      walls: [wall],
      openings: [{ ...door, wallId: "missing" }],
      furniture: [{ ...sofa, name: "كنبة" }],
      dimensions: [],
    });
    expect(output).toContain("\\U+0643");
    expect(output).not.toContain("0\nLINE\n8\nDOORS\n");
  });

  it("exports electrical and plumbing symbols to their own CAD layers", () => {
    const output = buildPlanDxf({ walls: [], openings: [], furniture: [], dimensions: [], systems });
    expect(output).toContain("0\nCIRCLE\n8\nELECTRICAL\n");
    expect(output).toContain("0\nCIRCLE\n8\nPLUMBING\n");
    expect(output).toContain("L1");
    expect(output).toContain("S1");
  });
});
