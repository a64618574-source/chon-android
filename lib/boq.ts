import type { WallSegment } from "@/lib/drawings";
import type { WallOpening } from "@/lib/openings";

export type RoomTakeoff = { areaSquareMeters: number; perimeterMeters: number };
export type BoqLine = {
  code: string;
  title: string;
  unit: "m" | "m²" | "قطعة";
  quantity: number;
  note?: string;
};

export type BoqInput = {
  walls: WallSegment[];
  openings: WallOpening[];
  rooms?: RoomTakeoff[];
  wallHeightMeters?: number;
  wastePercent?: number;
  electricalCount?: number;
  plumbingCount?: number;
  blockWidthMeters?: number;
  blockHeightMeters?: number;
  tileWidthMeters?: number;
  tileHeightMeters?: number;
};

const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const positive = (value: number | undefined, fallback: number, max: number) =>
  Number.isFinite(value) && (value as number) > 0 ? Math.min(value as number, max) : fallback;

/**
 * Produces an indicative architectural takeoff from the geometry currently
 * stored in a project. It is an estimate, not a construction specification.
 */
export function calculateBillOfQuantities(input: BoqInput): {
  wallLengthMeters: number;
  grossWallAreaSquareMeters: number;
  openingAreaSquareMeters: number;
  netWallAreaSquareMeters: number;
  floorAreaSquareMeters: number;
  roomPerimeterMeters: number;
  wastePercent: number;
  lines: BoqLine[];
} {
  const height = positive(input.wallHeightMeters, 3, 20);
  const waste = Number.isFinite(input.wastePercent)
    ? Math.max(0, Math.min(input.wastePercent as number, 50))
    : 5;
  const wallLength = input.walls.reduce((sum, wall) =>
    sum + Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y), 0);
  const grossWallArea = wallLength * height;
  const wallsById = new Map(input.walls.map(wall => [wall.id, wall]));
  const openingArea = input.openings.reduce((sum, opening) => {
    const wall = wallsById.get(opening.wallId);
    if (!wall || !Number.isFinite(opening.offsetMeters) || !Number.isFinite(opening.widthMeters) ||
      !Number.isFinite(opening.heightMeters) || !Number.isFinite(opening.sillHeightMeters)) return sum;
    const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    const remainingWidth = length - opening.offsetMeters;
    const availableHeight = height - opening.sillHeightMeters;
    if (opening.offsetMeters < 0 || remainingWidth <= 0 || availableHeight <= 0 ||
      opening.widthMeters <= 0 || opening.heightMeters <= 0) return sum;
    const width = Math.min(opening.widthMeters, remainingWidth);
    const openingHeight = Math.min(opening.heightMeters, availableHeight);
    return sum + width * openingHeight;
  }, 0);
  const netWallArea = Math.max(0, grossWallArea - openingArea);
  const floorArea = (input.rooms ?? []).reduce((sum, room) =>
    sum + (Number.isFinite(room.areaSquareMeters) && room.areaSquareMeters > 0 ? room.areaSquareMeters : 0), 0);
  const roomPerimeter = (input.rooms ?? []).reduce((sum, room) =>
    sum + (Number.isFinite(room.perimeterMeters) && room.perimeterMeters > 0 ? room.perimeterMeters : 0), 0);
  const factor = 1 + waste / 100;
  const blockArea = positive(input.blockWidthMeters, 0.4, 5) * positive(input.blockHeightMeters, 0.2, 5);
  const tileArea = positive(input.tileWidthMeters, 0.6, 5) * positive(input.tileHeightMeters, 0.6, 5);
  const electrical = Math.max(0, Math.floor(input.electricalCount ?? 0));
  const plumbing = Math.max(0, Math.floor(input.plumbingCount ?? 0));
  const lines: BoqLine[] = [
    { code: "WALL-LEN", title: "إجمالي أطوال الجدران", unit: "m", quantity: round(wallLength) },
    { code: "WALL-AREA", title: "مساحة الجدران الإجمالية", unit: "m²", quantity: round(grossWallArea) },
    { code: "OPEN-AREA", title: "مساحة الفتحات المخصومة", unit: "m²", quantity: round(openingArea) },
    { code: "PLASTER", title: "لياسة الجدران للوجهين", unit: "m²", quantity: round(netWallArea * 2), note: "على أساس وجهين كاملين." },
    { code: "PAINT", title: "دهان الجدران للوجهين", unit: "m²", quantity: round(netWallArea * 2), note: "لا يشمل الأسقف أو عدد طبقات الدهان." },
    { code: "BLOCK", title: "بلوك تقديري", unit: "قطعة", quantity: Math.ceil(netWallArea / blockArea * factor), note: `مقاس افتراضي ${positive(input.blockWidthMeters, 0.4, 5)}×${positive(input.blockHeightMeters, 0.2, 5)} م، وهدر ${waste}%.` },
    { code: "FLOOR", title: "مساحة الأرضيات المغلقة", unit: "m²", quantity: round(floorArea) },
    { code: "TILES", title: "بلاط أرضيات تقديري", unit: "قطعة", quantity: Math.ceil(floorArea / tileArea * factor), note: `مقاس افتراضي ${positive(input.tileWidthMeters, 0.6, 5)}×${positive(input.tileHeightMeters, 0.6, 5)} م، وهدر ${waste}%.` },
    { code: "SKIRT", title: "محيط الغرف المكتشفة", unit: "m", quantity: round(roomPerimeter), note: "قبل خصم فتحات الأبواب." },
    { code: "ELEC", title: "نقاط الكهرباء المسجلة", unit: "قطعة", quantity: electrical },
    { code: "PLUMB", title: "نقاط السباكة المسجلة", unit: "قطعة", quantity: plumbing },
  ];
  return {
    wallLengthMeters: round(wallLength),
    grossWallAreaSquareMeters: round(grossWallArea),
    openingAreaSquareMeters: round(openingArea),
    netWallAreaSquareMeters: round(netWallArea),
    floorAreaSquareMeters: round(floorArea),
    roomPerimeterMeters: round(roomPerimeter),
    wastePercent: waste,
    lines,
  };
}
