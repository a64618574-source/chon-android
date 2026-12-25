import { describe, expect, it } from "vitest";
import { parseFlooraDsl, validateFlooraLayout } from "../lib/dexter/floora-dsl";
import { flooraLayoutToWalls } from "../lib/dexter/floora-to-archon";

const sample = `
<context>
building { occupancy_type multifamily_residential storeys 3 level 1 elevation 30 }
structure { material reinforced_concrete }
massing { height 30 polygon 0,0 400,0 400,300 0,300 }
</context>
<completion>
spaces {
polygon core 150,100 200,100 200,150 150,150
polygon corridor 0,100 150,100 150,150 0,150
polygon living_unit 0,0 150,0 150,100 0,100
}
</completion>
`;

describe("DEXTER FLOORA adapter", () => {
  it("parses context, building metadata, massing and typed spaces", () => {
    const layout = parseFlooraDsl(sample);
    expect(layout.building.occupancyType).toBe("multifamily_residential");
    expect(layout.building.storeys).toBe(3);
    expect(layout.structure.material).toBe("reinforced_concrete");
    expect(layout.massing).toHaveLength(1);
    expect(layout.spaces.map(space => space.type)).toEqual(["core", "corridor", "living_unit"]);
    expect(validateFlooraLayout(layout)).toEqual([]);
  });

  it("preserves signed decimal coordinates and parses holes", () => {
    const layout = parseFlooraDsl(`
      massing { height 8.5 polygon -1.5,0 10,0 10,8.5 -1.5,8.5 holes { hole 1,1 2,1 2,2 1,2 } }
      spaces { polygon living_unit 0,0 4,0 4,3 0,3 }
    `);
    expect(layout.massing[0].coordinates[0]).toEqual({ x: -1.5, y: 0 });
    expect(layout.massing[0].holes).toHaveLength(1);
    expect(validateFlooraLayout(layout)).toEqual([]);
  });

  it("converts polygons into meter-based walls only with an explicit scale", () => {
    const layout = parseFlooraDsl(sample);
    const walls = flooraLayoutToWalls(layout, { unitsPerMeter: 100 });
    expect(walls.length).toBeGreaterThan(0);
    expect(walls[0].start.x).toBe(0);
    expect(walls.some(wall => wall.end.x === 4)).toBe(true);
    expect(() => flooraLayoutToWalls(layout, { unitsPerMeter: 0 })).toThrow();
  });

  it("reports missing geometry instead of silently accepting an empty model", () => {
    const layout = parseFlooraDsl("<context>building { occupancy_type residential}</context>");
    expect(validateFlooraLayout(layout)).toHaveLength(2);
  });
});
