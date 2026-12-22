import type { WallSegment } from "@/lib/drawings";
import type { WallOpening } from "@/lib/openings";

/** Split wall centerlines around valid door/window openings for clean plan exports. */
export function splitWallsAtOpenings(walls: WallSegment[], openings: WallOpening[]): WallSegment[] {
  return walls.flatMap(wall => {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length <= 1e-9) return [];
    const intervals = openings
      .filter(item => item.wallId === wall.id &&
        Number.isFinite(item.offsetMeters) && Number.isFinite(item.widthMeters) &&
        item.offsetMeters >= 0 && item.widthMeters > 0)
      .map(item => ({
        start: Math.max(0, Math.min(length, item.offsetMeters)),
        end: Math.max(0, Math.min(length, item.offsetMeters + item.widthMeters)),
      }))
      .filter(interval => interval.end - interval.start > 1e-9)
      .sort((a, b) => a.start - b.start);
    const merged: { start: number; end: number }[] = [];
    for (const interval of intervals) {
      const last = merged[merged.length - 1];
      if (last && interval.start <= last.end + 1e-9) last.end = Math.max(last.end, interval.end);
      else merged.push({ ...interval });
    }
    const gaps: { start: number; end: number }[] = [];
    let cursor = 0;
    for (const interval of merged) {
      if (interval.start - cursor > 1e-9) gaps.push({ start: cursor, end: interval.start });
      cursor = Math.max(cursor, interval.end);
    }
    if (length - cursor > 1e-9) gaps.push({ start: cursor, end: length });
    return gaps.map((gap, index) => ({
      id: `${wall.id}:export:${index}`,
      start: { x: wall.start.x + dx / length * gap.start, y: wall.start.y + dy / length * gap.start },
      end: { x: wall.start.x + dx / length * gap.end, y: wall.start.y + dy / length * gap.end },
    }));
  });
}
