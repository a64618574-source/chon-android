import type { WallSegment } from "@/lib/drawings";
import type { WallOpening } from "@/lib/openings";
import type { FurnitureElement } from "@/lib/furniture";
import type { PlanSystemElement, PlanSystemRoute } from "@/lib/systems";

export type Point3D = { x: number; y: number; z: number };
export type ModelFace = {
  id: string;
  kind: "wall" | "furniture" | "floor" | "system" | "route";
  color: string;
  points: [Point3D, Point3D, Point3D, Point3D];
  depth: number;
};
export type Model3D = {
  faces: ModelFace[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
  wallHeightMeters: number;
  wallThicknessMeters: number;
};

type BoxOptions = {
  id: string;
  kind: ModelFace["kind"];
  color: string;
  centerX: number;
  centerY: number;
  alongX: number;
  alongY: number;
  width: number;
  depth: number;
  bottom: number;
  height: number;
};

const FURNITURE_HEIGHTS: Record<string, number> = {
  "sofa-2": 0.82, "sofa-3": 0.82, armchair: 0.85, "coffee-table": 0.42,
  "tv-unit": 0.55, "single-bed": 0.5, "double-bed": 0.5, wardrobe: 2.1,
  "dining-table-4": 0.76, "dining-table-6": 0.76, "kitchen-counter": 0.9,
  fridge: 1.85, toilet: 0.42, bath: 0.6, desk: 0.75, "office-chair": 0.9,
};

function boxFaces(box: BoxOptions): ModelFace[] {
  const ux = box.alongX, uy = box.alongY;
  const vx = -uy, vy = ux;
  const point = (along: number, across: number, z: number): Point3D => ({
    x: box.centerX + ux * along + vx * across,
    y: box.centerY + uy * along + vy * across,
    z,
  });
  const a = -box.width / 2, b = box.width / 2;
  const c = -box.depth / 2, d = box.depth / 2;
  const z0 = box.bottom, z1 = box.bottom + box.height;
  const p000 = point(a,c,z0), p100 = point(b,c,z0), p110 = point(b,d,z0), p010 = point(a,d,z0);
  const p001 = point(a,c,z1), p101 = point(b,c,z1), p111 = point(b,d,z1), p011 = point(a,d,z1);
  const quads: [Point3D, Point3D, Point3D, Point3D][] = [
    [p001,p101,p111,p011], [p000,p100,p101,p001], [p100,p110,p111,p101],
    [p110,p010,p011,p111], [p010,p000,p001,p011], [p000,p010,p110,p100],
  ];
  return quads.map((points,index) => ({
    id: `${box.id}-face-${index}`, kind: box.kind, color: box.color, points,
    depth: points.reduce((sum,p) => sum + p.x + p.y - p.z * 0.35, 0) / 4,
  }));
}

export function buildModel3D(input: {
  walls: WallSegment[];
  openings: WallOpening[];
  furniture: FurnitureElement[];
  systems?: PlanSystemElement[];
  systemRoutes?: PlanSystemRoute[];
  floorElevationMeters?: number;
  wallHeightMeters?: number;
  wallThicknessMeters?: number;
}): Model3D {
  const elevation = input.floorElevationMeters ?? 0;
  const wallHeight = Math.max(2, Math.min(5, input.wallHeightMeters ?? 2.8));
  const thickness = Math.max(0.08, Math.min(0.4, input.wallThicknessMeters ?? 0.15));
  const faces: ModelFace[] = [];

  for (const wall of input.walls) {
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx,dy);
    if (length < 0.01) continue;
    const ux = dx / length, uy = dy / length;
    const related = input.openings.filter(o => o.wallId === wall.id).map(o => ({
      start: Math.max(0, Math.min(length, o.offsetMeters)),
      end: Math.max(0, Math.min(length, o.offsetMeters + o.widthMeters)),
      bottom: Math.max(0, o.sillHeightMeters),
      top: Math.min(wallHeight, o.sillHeightMeters + o.heightMeters),
    })).filter(o => o.end - o.start > 0.001 && o.top - o.bottom > 0.001);
    const xCuts = [...new Set([0,length,...related.flatMap(o => [o.start,o.end])])].sort((a,b) => a-b);
    for (let i=0;i<xCuts.length-1;i++) {
      const t0=xCuts[i], t1=xCuts[i+1], mid=(t0+t1)/2;
      const active=related.filter(o => mid > o.start-1e-6 && mid < o.end+1e-6);
      const zCuts=[...new Set([0,wallHeight,...active.flatMap(o => [o.bottom,o.top])])].sort((a,b)=>a-b);
      for(let z=0;z<zCuts.length-1;z++) {
        const z0=zCuts[z], z1=zCuts[z+1], zm=(z0+z1)/2;
        if(active.some(o => zm > o.bottom+1e-6 && zm < o.top-1e-6)) continue;
        if(z1-z0<0.001) continue;
        const centerAlong=(t0+t1)/2;
        faces.push(...boxFaces({
          id:`wall-${wall.id}-${i}-${z}`,kind:"wall",color:"#c8d2dc",
          centerX:wall.start.x+ux*centerAlong,centerY:wall.start.y+uy*centerAlong,
          alongX:ux,alongY:uy,width:t1-t0,depth:thickness,bottom:elevation+z0,height:z1-z0,
        }));
      }
    }
  }

  for(const item of input.furniture) {
    const angle=item.rotationDegrees*Math.PI/180;
    const height=FURNITURE_HEIGHTS[item.type] ?? 0.75;
    faces.push(...boxFaces({
      id:`furniture-${item.id}`,kind:"furniture",color:item.color,
      centerX:item.x,centerY:item.y,alongX:Math.cos(angle),alongY:Math.sin(angle),
      width:item.widthMeters,depth:item.depthMeters,bottom:elevation,height,
    }));
  }

  // Utility points are represented as small, color-coded 3D markers.
  for (const item of input.systems ?? []) {
    const angle = item.rotationDegrees * Math.PI / 180;
    const color = item.system === "electrical" ? "#e8b04b" : "#35d0e6";
    faces.push(...boxFaces({
      id: `system-${item.id}`, kind: "system", color,
      centerX: item.x, centerY: item.y,
      alongX: Math.cos(angle), alongY: Math.sin(angle),
      width: 0.14, depth: 0.14, bottom: elevation + 0.02, height: 0.12,
    }));
  }

  // Utility routes are schematic 3D ribbons; their elevations are visual offsets, not installation specifications.
  for (const route of input.systemRoutes ?? []) {
    const color = route.system === "electrical" ? "#f5c451" : "#54c7b5";
    const bottom = elevation + (route.system === "electrical" ? 0.22 : 0.10);
    for (let index = 1; index < route.points.length; index += 1) {
      const start = route.points[index - 1];
      const end = route.points[index];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (!Number.isFinite(length) || length < 0.01) continue;
      faces.push(...boxFaces({
        id: `route-${route.id}-segment-${index - 1}`, kind: "route", color,
        centerX: (start.x + end.x) / 2, centerY: (start.y + end.y) / 2,
        alongX: dx / length, alongY: dy / length,
        width: length, depth: 0.035, bottom, height: 0.025,
      }));
    }
  }

  // Add a subtle floor slab under all generated geometry.
  const geometryPoints = faces.flatMap(face => face.points);
  if (geometryPoints.length) {
    const minX = Math.min(...geometryPoints.map(point => point.x)) - 0.35;
    const maxX = Math.max(...geometryPoints.map(point => point.x)) + 0.35;
    const minY = Math.min(...geometryPoints.map(point => point.y)) - 0.35;
    const maxY = Math.max(...geometryPoints.map(point => point.y)) + 0.35;
    const z = elevation - 0.01;
    const points: [Point3D, Point3D, Point3D, Point3D] = [
      { x: minX, y: minY, z }, { x: maxX, y: minY, z },
      { x: maxX, y: maxY, z }, { x: minX, y: maxY, z },
    ];
    faces.push({ id: "floor-slab", kind: "floor", color: "#263648", points, depth: -1_000_000 });
  }

  const all=faces.flatMap(face=>face.points);
  const bounds=all.length ? {
    minX:Math.min(...all.map(p=>p.x)),maxX:Math.max(...all.map(p=>p.x)),
    minY:Math.min(...all.map(p=>p.y)),maxY:Math.max(...all.map(p=>p.y)),
    minZ:Math.min(...all.map(p=>p.z)),maxZ:Math.max(...all.map(p=>p.z)),
  } : {minX:0,maxX:1,minY:0,maxY:1,minZ:0,maxZ:wallHeight};
  return {faces:faces.sort((a,b)=>a.depth-b.depth),bounds,wallHeightMeters:wallHeight,wallThicknessMeters:thickness};
}
