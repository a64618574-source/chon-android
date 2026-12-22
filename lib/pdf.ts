import type { WallSegment } from "@/lib/drawings";
import type { WallOpening } from "@/lib/openings";
import type { FurnitureElement } from "@/lib/furniture";
import type { PlanDimension } from "@/lib/dimensions";
import type { PlanSystemElement, PlanSystemRoute } from "@/lib/systems";
import { splitWallsAtOpenings } from "./opening-geometry";

type Point = { x: number; y: number };
const safeText = (value: string) => value.replace(/[^\x20-\x7E]/g, " ").replace(/[\\()]/g, "\\$&").slice(0, 90);

export function buildPlanPdf(input: {
  walls: WallSegment[];
  openings: WallOpening[];
  furniture: FurnitureElement[];
  dimensions: PlanDimension[];
  systems?: PlanSystemElement[];
  systemRoutes?: PlanSystemRoute[];
  projectName?: string;
  floorName?: string;
}): string {
  const points: Point[] = [];
  for (const wall of input.walls) points.push(wall.start, wall.end);
  for (const item of input.furniture) {
    points.push({ x: item.x - item.widthMeters / 2, y: item.y - item.depthMeters / 2 });
    points.push({ x: item.x + item.widthMeters / 2, y: item.y + item.depthMeters / 2 });
  }
  for (const dimension of input.dimensions) points.push(dimension.start, dimension.end);
  for (const route of input.systemRoutes ?? []) points.push(...route.points);
  for (const item of input.systems ?? []) points.push({ x: item.x - 0.12, y: item.y - 0.12 }, { x: item.x + 0.12, y: item.y + 0.12 });
  if (!points.length) points.push({ x: 0, y: 0 }, { x: 1, y: 1 });
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y));
  const spanX = Math.max(maxX - minX, 0.5), spanY = Math.max(maxY - minY, 0.5);
  const scale = Math.min(480 / spanX, 620 / spanY);
  const ox = 55 + (480 - spanX * scale) / 2, oy = 105 + (620 - spanY * scale) / 2;
  const map = (p: Point): Point => ({ x: ox + (p.x - minX) * scale, y: oy + (p.y - minY) * scale });
  const commands: string[] = ["0.12 w", "0 G"];
  const drawLine = (a: Point, b: Point) => {
    const p1 = map(a), p2 = map(b);
    commands.push(`${p1.x.toFixed(2)} ${p1.y.toFixed(2)} m ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} l S`);
  };
  for (const wall of splitWallsAtOpenings(input.walls, input.openings)) drawLine(wall.start, wall.end);
  for (const opening of input.openings) {
    const wall = input.walls.find(item => item.id === opening.wallId);
    if (!wall) continue;
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const a = { x: wall.start.x + dx / length * opening.offsetMeters, y: wall.start.y + dy / length * opening.offsetMeters };
    const b = { x: a.x + dx / length * opening.widthMeters, y: a.y + dy / length * opening.widthMeters };
    const nx = -dy / length * 0.06, ny = dx / length * 0.06;
    drawLine({ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny });
    drawLine({ x: a.x - nx, y: a.y - ny }, { x: b.x - nx, y: b.y - ny });
  }
  for (const item of input.furniture) {
    const angle = item.rotationDegrees * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy]) => ({
      x: item.x + sx * item.widthMeters / 2 * c - sy * item.depthMeters / 2 * s,
      y: item.y + sx * item.widthMeters / 2 * s + sy * item.depthMeters / 2 * c,
    }));
    for (let i = 0; i < corners.length; i++) drawLine(corners[i], corners[(i + 1) % corners.length]);
  }
  for (const dimension of input.dimensions) drawLine(dimension.start, dimension.end);
  for (const item of input.systems ?? []) {
    const radius = 0.08;
    const ring = Array.from({ length: 8 }, (_, index) => ({
      x: item.x + Math.cos(index * Math.PI / 4) * radius,
      y: item.y + Math.sin(index * Math.PI / 4) * radius,
    }));
    for (let i = 0; i < ring.length; i++) drawLine(ring[i], ring[(i + 1) % ring.length]);
    drawLine({ x: item.x - radius * 0.65, y: item.y }, { x: item.x + radius * 0.65, y: item.y });
    drawLine({ x: item.x, y: item.y - radius * 0.65 }, { x: item.x, y: item.y + radius * 0.65 });
    const at = map({ x: item.x + 0.11, y: item.y - 0.08 });
    commands.push(`BT /F1 5 Tf ${at.x.toFixed(2)} ${at.y.toFixed(2)} Td (${safeText(item.label || item.kind.toUpperCase())}) Tj ET`);
  }
  for (const route of input.systemRoutes ?? []) {
    for (let index = 1; index < route.points.length; index++) {
      drawLine(route.points[index - 1], route.points[index]);
    }
    for (const point of route.points.slice(1, -1)) {
      const center = map(point);
      drawLine({ x: point.x - 0.045, y: point.y }, { x: point.x + 0.045, y: point.y });
      drawLine({ x: point.x, y: point.y - 0.045 }, { x: point.x, y: point.y + 0.045 });
    }
    const routeLength = route.points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route.points[index].x, point.y - route.points[index].y), 0);
    const middle = map(route.points[Math.floor(route.points.length / 2)]);
    commands.push(`BT /F1 5 Tf ${middle.x.toFixed(2)} ${(middle.y + 5).toFixed(2)} Td (${safeText(`${route.label || route.kind} ${routeLength.toFixed(2)}m`)}) Tj ET`);
  }
  const project = safeText(input.projectName || "ARCHON Project");
  const floor = safeText(input.floorName || "Floor");
  const title = safeText(`${project} - ${floor}`);
  const electricalCount = (input.systems ?? []).filter(item => item.system === "electrical").length;
  const plumbingCount = (input.systems ?? []).filter(item => item.system === "plumbing").length;
  const electricalRouteCount = (input.systemRoutes ?? []).filter(item => item.system === "electrical").length;
  const plumbingRouteCount = (input.systemRoutes ?? []).filter(item => item.system === "plumbing").length;
  const summary = safeText(`Walls: ${input.walls.length} | Openings: ${input.openings.length} | Furniture: ${input.furniture.length} | Dimensions: ${input.dimensions.length} | Electrical: ${electricalCount} | Plumbing: ${plumbingCount}`);
  const routeSummary = safeText(`Electrical routes: ${electricalRouteCount} | Plumbing routes: ${plumbingRouteCount}`);
  commands.push("BT /F1 16 Tf 50 800 Td (ARCHON - PLAN EXPORT) Tj ET");
  commands.push(`BT /F1 10 Tf 50 780 Td (${title}) Tj ET`);
  commands.push(`BT /F1 8 Tf 50 765 Td (${summary}) Tj ET`);
  commands.push(`BT /F1 8 Tf 50 750 Td (${routeSummary}) Tj ET`);
  commands.push("BT /F1 8 Tf 50 35 Td (Schematic plan - verify dimensions before construction.) Tj ET");
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n%ARCHON\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}
