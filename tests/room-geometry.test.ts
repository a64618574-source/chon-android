import { describe, expect, it } from "vitest";
import { findPlanRooms } from "../lib/room-geometry";
import type { WallSegment } from "../lib/drawings";

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): WallSegment => ({
  id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 },
});

describe("planar room detection", () => {
  it("detects a simple closed room and calculates area and perimeter", () => {
    const rooms = findPlanRooms([
      wall("a", 0, 0, 4, 0), wall("b", 4, 0, 4, 3),
      wall("c", 4, 3, 0, 3), wall("d", 0, 3, 0, 0),
    ]);
    expect(rooms).toHaveLength(1);
    expect(rooms[0].areaSquareMeters).toBeCloseTo(12);
    expect(rooms[0].perimeterMeters).toBeCloseTo(14);
  });

  it("detects adjacent rooms that share a wall and have T-junctions", () => {
    const rooms = findPlanRooms([
      wall("top", 0, 0, 8, 0), wall("bottom", 0, 4, 8, 4),
      wall("left", 0, 0, 0, 4), wall("right", 8, 0, 8, 4),
      wall("partition", 4, 0, 4, 4),
    ]);
    expect(rooms).toHaveLength(2);
    expect(rooms.map(room => room.areaSquareMeters).sort((a, b) => a - b)).toEqual([16, 16]);
    expect(rooms.every(room => Math.abs(room.perimeterMeters - 16) < 0.001)).toBe(true);
  });

  it("splits intersecting walls and detects all four bounded faces", () => {
    const rooms = findPlanRooms([
      wall("top", 0, 0, 4, 0), wall("right", 4, 0, 4, 4),
      wall("bottom", 4, 4, 0, 4), wall("left", 0, 4, 0, 0),
      wall("vertical", 2, 0, 2, 4), wall("horizontal", 0, 2, 4, 2),
    ]);
    expect(rooms).toHaveLength(4);
    expect(rooms.every(room => Math.abs(room.areaSquareMeters - 4) < 0.001)).toBe(true);
  });

  it("handles walls whose intersections are not pre-split and ignores duplicate or zero-length edges", () => {
    const rooms = findPlanRooms([
      wall("top", 0, 0, 4, 0), wall("right", 4, 0, 4, 4),
      wall("bottom", 4, 4, 0, 4), wall("left", 0, 4, 0, 0),
      wall("duplicate", 0, 0, 4, 0), wall("zero", 2, 2, 2, 2),
    ]);
    expect(rooms).toHaveLength(1);
    expect(rooms[0].areaSquareMeters).toBeCloseTo(16);
  });

  it("ignores open wall chains that do not enclose an area", () => {
    expect(findPlanRooms([
      wall("a", 0, 0, 4, 0), wall("b", 4, 0, 4, 3),
    ])).toEqual([]);
  });


  it("does not count dangling wall branches as part of a room perimeter", () => {
    const rooms = findPlanRooms([
      wall("top", 0, 0, 4, 0), wall("right", 4, 0, 4, 3),
      wall("bottom", 4, 3, 0, 3), wall("left", 0, 3, 0, 0),
      wall("spur", 2, 0, 2, -2),
    ]);
    expect(rooms).toHaveLength(1);
    expect(rooms[0].areaSquareMeters).toBeCloseTo(12);
    expect(rooms[0].perimeterMeters).toBeCloseTo(14);
  });

  it("supports a diagonal intersection inside a closed boundary", () => {
    const rooms = findPlanRooms([
      wall("top", 0, 0, 4, 0), wall("right", 4, 0, 4, 4),
      wall("bottom", 4, 4, 0, 4), wall("left", 0, 4, 0, 0),
      wall("diagonal-a", 0, 0, 4, 4), wall("diagonal-b", 4, 0, 0, 4),
    ]);
    expect(rooms).toHaveLength(4);
    expect(rooms.reduce((sum, room) => sum + room.areaSquareMeters, 0)).toBeCloseTo(16);
  });
});
