import { describe, expect, it } from "vitest";
import { calculateBillOfQuantities } from "../lib/boq";
import type { WallSegment } from "../lib/drawings";
import type { WallOpening } from "../lib/openings";

const walls: WallSegment[] = [
  { id: "w1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 } },
  { id: "w2", start: { x: 4, y: 0 }, end: { x: 4, y: 3 } },
];
const door: WallOpening = {
  id: "d1", wallId: "w1", kind: "door", offsetMeters: 1,
  widthMeters: 1, heightMeters: 2, sillHeightMeters: 0, createdAt: new Date(0).toISOString(),
};

describe("calculateBillOfQuantities", () => {
  it("calculates net wall finishes and material estimates with waste", () => {
    const result = calculateBillOfQuantities({
      walls, openings: [door], wallHeightMeters: 3, wastePercent: 10,
      rooms: [{ areaSquareMeters: 12, perimeterMeters: 14 }],
      electricalCount: 4, plumbingCount: 2,
    });
    expect(result.wallLengthMeters).toBe(7);
    expect(result.grossWallAreaSquareMeters).toBe(21);
    expect(result.openingAreaSquareMeters).toBe(2);
    expect(result.netWallAreaSquareMeters).toBe(19);
    expect(result.floorAreaSquareMeters).toBe(12);
    expect(result.lines.find(line => line.code === "PLASTER")?.quantity).toBe(38);
    expect(result.lines.find(line => line.code === "BLOCK")?.quantity).toBe(Math.ceil(19 / 0.08 * 1.1));
    expect(result.lines.find(line => line.code === "TILES")?.quantity).toBe(Math.ceil(12 / 0.36 * 1.1));
    expect(result.lines.find(line => line.code === "ELEC")?.quantity).toBe(4);
  });

  it("ignores orphan and invalid openings and clamps excessive opening dimensions", () => {
    const result = calculateBillOfQuantities({
      walls: [walls[0]],
      openings: [
        door,
        { ...door, id: "orphan", wallId: "missing" },
        { ...door, id: "bad", offsetMeters: -1 },
        { ...door, id: "oversize", offsetMeters: 3.5, widthMeters: 9, heightMeters: 9 },
      ],
    });
    expect(result.openingAreaSquareMeters).toBe(3.5);
    expect(result.netWallAreaSquareMeters).toBe(8.5);
  });

  it("bounds waste and dimensions and returns zero for an empty plan", () => {
    const result = calculateBillOfQuantities({
      walls: [], openings: [], wastePercent: 100,
      rooms: [{ areaSquareMeters: -5, perimeterMeters: Number.NaN }],
    });
    expect(result.wastePercent).toBe(50);
    expect(result.floorAreaSquareMeters).toBe(0);
    expect(result.lines.find(line => line.code === "BLOCK")?.quantity).toBe(0);
  });
});
