import { describe, expect, it } from "vitest";
import { buildPlanPdf } from "../lib/pdf";
import type { WallSegment } from "../lib/drawings";
import type { WallOpening } from "../lib/openings";
import type { FurnitureElement } from "../lib/furniture";
import type { PlanDimension } from "../lib/dimensions";
import type { PlanSystemElement, PlanSystemRoute } from "../lib/systems";

const wall: WallSegment = { id: "w1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 } };
const door: WallOpening = { id: "d1", wallId: "w1", kind: "door", offsetMeters: 1, widthMeters: 0.9, heightMeters: 2.1, sillHeightMeters: 0, createdAt: new Date(0).toISOString() };
const sofa: FurnitureElement = { id: "f1", type: "sofa-2", name: "Sofa", x: 2, y: 1, widthMeters: 1.8, depthMeters: 0.8, rotationDegrees: 30, color: "#8899aa", createdAt: new Date(0).toISOString() };
const dimension: PlanDimension = { id: "m1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, offsetMeters: 0.35, label: "4.00 m", createdAt: new Date(0).toISOString() };
const systems: PlanSystemElement[] = [
  { id: "e1", system: "electrical", kind: "light", x: 1, y: 1, rotationDegrees: 0, label: "L1", createdAt: new Date(0).toISOString() },
  { id: "p1", system: "plumbing", kind: "sink", x: 3, y: 1, rotationDegrees: 90, label: "S1", createdAt: new Date(0).toISOString() },
];

const systemRoutes: PlanSystemRoute[] = [{ id: "r1", system: "electrical", kind: "lighting", fromElementId: "e1", toElementId: "e2", points: [{ x: 1, y: 1 }, { x: 2, y: 1.5 }, { x: 3, y: 1 }], label: "Lighting", createdAt: new Date(0).toISOString() }];

describe("buildPlanPdf", () => {
  it("creates a valid single-page PDF structure with an xref table", () => {
    const output = buildPlanPdf({ walls: [wall], openings: [door], furniture: [sofa], dimensions: [dimension], projectName: "Sample", floorName: "Ground" });
    expect(output.startsWith("%PDF-1.4")).toBe(true);
    expect(output).toContain("/Type /Catalog");
    expect(output).toContain("/MediaBox [0 0 595 842]");
    expect(output).toContain("xref\n0 6");
    expect(output.endsWith("%%EOF\n")).toBe(true);
    const startXref = Number(output.match(/startxref\n(\d+)/)?.[1]);
    expect(output.slice(startXref, startXref + 4)).toBe("xref");
    const objectOffset = Number(output.match(/xref\n0 6\n[0-9]{10} 65535 f \n([0-9]{10})/)?.[1]);
    expect(output.slice(objectOffset, objectOffset + 8)).toBe("1 0 obj\n");
  });

  it("includes drawing metadata and vector path commands", () => {
    const output = buildPlanPdf({ walls: [wall], openings: [door], furniture: [sofa], dimensions: [dimension], systems, projectName: "Sample", floorName: "Level 1" });
    expect(output).toContain("(Sample - Level 1)");
    expect(output).toContain("(Walls: 1 | Openings: 1 | Furniture: 1 | Dimensions: 1 | Electrical: 1 | Plumbing: 1)");
    expect(output).toContain(" m ");
    expect(output).toContain(" l S");
    expect(output.match(/ m .* l S/g)?.length).toBeGreaterThanOrEqual(11);
    expect(output).toContain("(L1)");
    expect(output).toContain("(S1)");
  });

  it("renders utility routes and includes their extents and counts", () => {
    const output = buildPlanPdf({ walls: [], openings: [], furniture: [], dimensions: [], systemRoutes });
    expect(output).toContain("E-routes: 1");
    expect(output).toContain("P-routes: 0");
    expect(output).toContain("(Lighting 2.24m)");
    expect(output.match(/ m .* l S/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it("handles an empty plan and sanitizes non-ASCII metadata", () => {
    const output = buildPlanPdf({ walls: [], openings: [], furniture: [], dimensions: [], projectName: "مشروع" });
    expect(output).toContain("(      - Floor)");
    expect(output).toContain("%%EOF");
  });
});
