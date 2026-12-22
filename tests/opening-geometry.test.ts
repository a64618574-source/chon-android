import { describe, expect, it } from "vitest";
import { splitWallsAtOpenings } from "../lib/opening-geometry";
import type { WallSegment } from "../lib/drawings";
import type { WallOpening } from "../lib/openings";

const wall: WallSegment = { id: "w1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 } };
const opening = (id: string, offsetMeters: number, widthMeters: number): WallOpening => ({
  id, wallId: "w1", kind: "door", offsetMeters, widthMeters,
  heightMeters: 2, sillHeightMeters: 0, createdAt: new Date(0).toISOString(),
});

describe("splitWallsAtOpenings", () => {
  it("splits a wall into the remaining segments around an opening", () => {
    const result = splitWallsAtOpenings([wall], [opening("d1", 1, 1)]);
    expect(result).toHaveLength(2);
    expect(result.map(item => [item.start.x, item.end.x])).toEqual([[0, 1], [2, 4]]);
  });

  it("merges overlapping openings and clips openings to wall bounds", () => {
    const result = splitWallsAtOpenings([wall], [
      opening("a", 1, 1.5), opening("b", 2, 1.5), opening("c", 3.5, 3),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].start.x).toBe(0);
    expect(result[0].end.x).toBe(1);
  });

  it("ignores invalid/orphan openings and handles rotated walls", () => {
    const vertical = { ...wall, start: { x: 2, y: 1 }, end: { x: 2, y: 5 } };
    const result = splitWallsAtOpenings([vertical], [
      { ...opening("orphan", 1, 1), wallId: "missing" },
      { ...opening("bad", 1, -1), wallId: "w1" },
      { ...opening("valid", 1, 2), wallId: "w1" },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map(item => [item.start.y, item.end.y])).toEqual([[1, 2], [4, 5]]);
  });

  it("returns no geometry for a zero-length wall", () => {
    expect(splitWallsAtOpenings([{ ...wall, end: wall.start }], [])).toEqual([]);
  });
});
