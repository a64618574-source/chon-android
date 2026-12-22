import type { WallSegment } from "@/lib/drawings";
import type { WallOpening } from "@/lib/openings";
import type { FurnitureElement } from "@/lib/furniture";
import type { PlanDimension } from "@/lib/dimensions";
import type { PlanSystemElement, PlanSystemRoute } from "@/lib/systems";
import { splitWallsAtOpenings } from "./opening-geometry";

type Pair = { x: number; y: number };
const pair = (x: number, y: number): Pair => ({ x, y });
const line = (a: Pair, b: Pair, layer: string) =>
  `0\nLINE\n8\n${layer}\n10\n${a.x.toFixed(4)}\n20\n${(-a.y).toFixed(4)}\n30\n0\n11\n${b.x.toFixed(4)}\n21\n${(-b.y).toFixed(4)}\n31\n0\n`;
const escapeDxfText = (value: string) => Array.from(value.replace(/[\r\n]/g, " ")).map(character => {
  const code = character.codePointAt(0) ?? 32;
  return code >= 32 && code <= 126 ? character : `\\U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
}).join("");
const text = (at: Pair, value: string, height: number, layer: string) =>
  `0\nTEXT\n8\n${layer}\n10\n${at.x.toFixed(4)}\n20\n${(-at.y).toFixed(4)}\n30\n0\n40\n${height.toFixed(3)}\n1\n${escapeDxfText(value)}\n`;

function rotatedCorners(item: FurnitureElement): Pair[] {
  const angle = item.rotationDegrees * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy]) => pair(
    item.x + sx * item.widthMeters / 2 * cos - sy * item.depthMeters / 2 * sin,
    item.y + sx * item.widthMeters / 2 * sin + sy * item.depthMeters / 2 * cos,
  ));
}

export function buildPlanDxf(input: {
  walls: WallSegment[];
  openings: WallOpening[];
  furniture: FurnitureElement[];
  dimensions: PlanDimension[];
  drawingName?: string;
  systems?: PlanSystemElement[];
  systemRoutes?: PlanSystemRoute[];
}): string {
  const entities: string[] = [];
  for (const wall of splitWallsAtOpenings(input.walls, input.openings)) entities.push(line(pair(wall.start.x, wall.start.y), pair(wall.end.x, wall.end.y), "WALLS"));
  for (const opening of input.openings) {
    const wall = input.walls.find(item => item.id === opening.wallId);
    if (!wall) continue;
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx, dy);
    if (length <= 0) continue;
    const ux = dx / length, uy = dy / length;
    const a = pair(wall.start.x + ux * opening.offsetMeters, wall.start.y + uy * opening.offsetMeters);
    const b = pair(wall.start.x + ux * (opening.offsetMeters + opening.widthMeters), wall.start.y + uy * (opening.offsetMeters + opening.widthMeters));
    const nx = -uy * 0.06, ny = ux * 0.06;
    const layer = opening.kind === "door" ? "DOORS" : "WINDOWS";
    entities.push(line(pair(a.x + nx, a.y + ny), pair(b.x + nx, b.y + ny), layer));
    entities.push(line(pair(a.x - nx, a.y - ny), pair(b.x - nx, b.y - ny), layer));
  }
  for (const item of input.furniture) {
    const corners = rotatedCorners(item);
    for (let i = 0; i < corners.length; i++) entities.push(line(corners[i], corners[(i + 1) % corners.length], "FURNITURE"));
    entities.push(text(pair(item.x, item.y), item.name, 0.12, "FURNITURE"));
  }
  for (const dimension of input.dimensions) {
    const dx = dimension.end.x - dimension.start.x, dy = dimension.end.y - dimension.start.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const nx = -dy / length * dimension.offsetMeters, ny = dx / length * dimension.offsetMeters;
    const a = pair(dimension.start.x + nx, dimension.start.y + ny);
    const b = pair(dimension.end.x + nx, dimension.end.y + ny);
    entities.push(line(a, b, "DIMENSIONS"));
    entities.push(line(pair(dimension.start.x, dimension.start.y), a, "DIMENSIONS"));
    entities.push(line(pair(dimension.end.x, dimension.end.y), b, "DIMENSIONS"));
    entities.push(text(pair((a.x + b.x) / 2, (a.y + b.y) / 2), dimension.label, 0.12, "DIMENSIONS"));
  }
  for (const item of input.systems ?? []) {
    const layer = item.system === "electrical" ? "ELECTRICAL" : "PLUMBING";
    entities.push(`0\nCIRCLE\n8\n${layer}\n10\n${item.x.toFixed(4)}\n20\n${(-item.y).toFixed(4)}\n30\n0\n40\n0.08\n`);
    entities.push(text(pair(item.x + 0.12, item.y), item.label || item.kind.toUpperCase(), 0.10, layer));
  }
  for (const route of input.systemRoutes ?? []) {
    const layer = route.system === "electrical" ? "ELECTRICAL_ROUTES" : "PLUMBING_ROUTES";
    for (let index = 1; index < route.points.length; index++) {
      entities.push(line(pair(route.points[index - 1].x, route.points[index - 1].y), pair(route.points[index].x, route.points[index].y), layer));
    }
    for (const point of route.points.slice(1, -1)) {
      entities.push(`0\\nCIRCLE\\n8\\n${layer}\\n10\\n${point.x.toFixed(4)}\\n20\\n${(-point.y).toFixed(4)}\\n30\\n0\\n40\\n0.045\\n`);
    }
    const routeLength = route.points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route.points[index].x, point.y - route.points[index].y), 0);
    const middle = route.points[Math.floor(route.points.length / 2)];
    entities.push(text(pair(middle.x, middle.y), `${route.label || route.kind} ${routeLength.toFixed(2)}m`, 0.10, layer));
  }
  const layers = ["WALLS", "DOORS", "WINDOWS", "FURNITURE", "DIMENSIONS", "ELECTRICAL", "PLUMBING", "ELECTRICAL_ROUTES", "PLUMBING_ROUTES"];
  const linetypes = `0\nTABLE\n2\nLTYPE\n70\n1\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0\n0\nENDTAB\n`;
  const table = `0\nSECTION\n2\nTABLES\n` + linetypes + `0\nTABLE\n2\nLAYER\n70\n${layers.length}\n` +
    layers.map(name => `0\nLAYER\n2\n${name}\n70\n0\n62\n7\n6\nCONTINUOUS\n`).join("") +
    "0\nENDTAB\n0\nENDSEC\n";
  const header = `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n6\n9\n$DWGNAME\n1\n${(input.drawingName || "ARCHON_PLAN").replace(/[^A-Za-z0-9_-]/g, "_")}\n0\nENDSEC\n`;
  return header + table + "0\nSECTION\n2\nENTITIES\n" + entities.join("") + "0\nENDSEC\n0\nEOF\n";
}
