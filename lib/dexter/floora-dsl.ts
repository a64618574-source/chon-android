/**
 * FLOORA DSL parser for DEXTER AI.
 *
 * The upstream FLOORA DSL is a compact architectural representation.
 * Coordinates are intentionally kept in source units: callers must provide
 * an explicit scale before importing them into Archon's meter-based drawing.
 */
export type FlooraPoint = { x: number; y: number };
export type FlooraPolygon = {
  type: string;
  coordinates: FlooraPoint[];
  holes: FlooraPoint[][];
};
export type FlooraMassing = {
  height: number;
  coordinates: FlooraPoint[];
  holes: FlooraPoint[][];
};
export type FlooraLayout = {
  building: {
    occupancyType?: string;
    storeys?: number;
    level?: number;
    elevation?: number;
  };
  structure: { material?: string };
  massing: FlooraMassing[];
  spaces: FlooraPolygon[];
  prompt: string;
  completion: string;
};

const NUMBER = "-?(?:\\d+\\.?\\d*|\\.\\d+)";
const PAIR = `${NUMBER}\\s*,\\s*${NUMBER}`;
const COORDINATE_SEQUENCE = `${PAIR}(?:\\s+${PAIR})*`;

type Block = { content: string; start: number; end: number };

/** Read balanced named blocks, including nested holes blocks. */
function findBlocks(source: string, name: string): Block[] {
  const opening = new RegExp(`\\\\b${name}\\\\s*\\\\{`, "g");
  const blocks: Block[] = [];
  let match: RegExpExecArray | null;
  while ((match = opening.exec(source))) {
    const braceStart = source.indexOf("{", match.index);
    let depth = 0;
    let end = -1;
    for (let index = braceStart; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) { end = index + 1; break; }
      }
    }
    if (end < 0) continue;
    blocks.push({ content: source.slice(braceStart + 1, end - 1), start: match.index, end });
    opening.lastIndex = end;
  }
  return blocks;
}

function readPoints(value: string): FlooraPoint[] {
  const pairPattern = new RegExp(PAIR, "g");
  return [...value.matchAll(pairPattern)].map(match => {
    const [x, y] = match[0].split(",").map(part => Number(part.trim()));
    return { x, y };
  });
}

function readHoles(block: string): FlooraPoint[][] {
  const holes: FlooraPoint[][] = [];
  const holePattern = new RegExp(`\\\\bhole\\\\s+(${COORDINATE_SEQUENCE})`, "g");
  for (const match of block.matchAll(holePattern)) {
    const ring = readPoints(match[1]);
    if (ring.length >= 3) holes.push(ring);
  }
  return holes;
}

function readMassingPolygon(block: string): { coordinates: FlooraPoint[]; holes: FlooraPoint[][] } | undefined {
  const polygonPattern = new RegExp(\`\\\\bpolygon\\\\s+(\${COORDINATE_SEQUENCE})\`, "g");
  const match = polygonPattern.exec(block);
  if (!match) return undefined;
  const start = (match.index ?? 0) + match[0].length;
  const holesMatch = block.slice(start).match(new RegExp("^\\\\s*holes\\\\s*\\\\{([\\\\s\\\\S]*?)\\\\}"));
  return {
    coordinates: readPoints(match[1]),
    holes: holesMatch ? readHoles(holesMatch[1]) : [],
  };
}

function readPolygons(block: string): FlooraPolygon[] {
  const polygons: FlooraPolygon[] = [];
  const polygonPattern = new RegExp(
    `\\\\bpolygon\\\\s+(\\\\w+)\\\\s+(${COORDINATE_SEQUENCE})`,
    "g",
  );
  for (const match of block.matchAll(polygonPattern)) {
    const start = (match.index ?? 0) + match[0].length;
    const tail = block.slice(start);
    const holesMatch = tail.match(/^\s*holes\s*\{([\s\S]*?)\}/);
    polygons.push({
      type: match[1],
      coordinates: readPoints(match[2]),
      holes: holesMatch ? readHoles(holesMatch[1]) : [],
    });
  }
  return polygons;
}

/** Extract prompt and completion blocks using FLOORA's public format. */
export function extractFlooraText(generatedText: string): { prompt: string; completion: string; combined: string } {
  const context = generatedText.match(/<context>([\s\S]*?)<\/context>/);
  const completion = generatedText.match(/<completion>([\s\S]*?)(?:<\/completion>|$)/);
  const promptText = context?.[1]?.trim() ?? "";
  const completionText = completion?.[1]?.trim() ?? "";
  const combined = [promptText, completionText].filter(Boolean).join(" ");
  return { prompt: promptText, completion: completionText, combined: combined || generatedText.trim() };
}

/** Parse FLOORA output without assuming that its coordinate units are meters. */
export function parseFlooraDsl(generatedText: string): FlooraLayout {
  const extracted = extractFlooraText(generatedText);
  const source = extracted.combined;
  const buildingBlock = findBlocks(source, "building")[0]?.content ?? "";
  const structureBlock = findBlocks(source, "structure")[0]?.content ?? "";
  const massingBlocks = findBlocks(source, "massing");
  const spacesBlocks = findBlocks(source, "spaces");

  const numberField = (name: string, text: string) => {
    const match = text.match(new RegExp(`\\\\b${name}\\\\s+(${NUMBER})`));
    return match ? Number(match[1]) : undefined;
  };
  const occupancy = buildingBlock.match(/\boccupancy_type\s+([\w-]+)/);
  const material = structureBlock.match(/\bmaterial\s+([\w-]+)/);

  const massing: FlooraMassing[] = [];
  for (const block of massingBlocks) {
    const polygon = readMassingPolygon(block.content);
    const height = numberField("height", block.content);
    if (polygon && height !== undefined) massing.push({ height, coordinates: polygon.coordinates, holes: polygon.holes });
  }

  let spaces: FlooraPolygon[] = spacesBlocks.flatMap(block => readPolygons(block.content));
  if (spacesBlocks.length === 0) {
    const excluded = massingBlocks.map(block => [block.start, block.end] as const);
    spaces = readPolygons(source).filter(polygon => {
      // The fallback is only for flat DSL strings without an enclosing spaces block.
      const polygonIndex = source.indexOf(`polygon ${polygon.type}`);
      return !excluded.some(([start, end]) => polygonIndex >= start && polygonIndex < end);
    });
  }

  return {
    building: {
      occupancyType: occupancy?.[1],
      storeys: numberField("storeys", buildingBlock),
      level: numberField("level", buildingBlock),
      elevation: numberField("elevation", buildingBlock),
    },
    structure: { material: material?.[1] },
    massing,
    spaces,
    prompt: extracted.prompt,
    completion: extracted.completion,
  };
}

export function validateFlooraLayout(layout: FlooraLayout): string[] {
  const errors: string[] = [];
  if (layout.massing.length === 0) errors.push("لا يحتوي الناتج على حدود كتلة المبنى (massing).");
  if (layout.spaces.length === 0) errors.push("لا يحتوي الناتج على أي مساحات (spaces).");
  const checkRing = (ring: FlooraPoint[], label: string) => {
    if (ring.length < 3) errors.push(`${label}: يجب أن يحتوي المضلع على ثلاث نقاط على الأقل.`);
    if (ring.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
      errors.push(`${label}: توجد إحداثيات غير صالحة.`);
    }
  };
  layout.massing.forEach((item, index) => {
    checkRing(item.coordinates, `massing[${index}]`);
    item.holes.forEach((ring, holeIndex) => checkRing(ring, `massing[${index}].holes[${holeIndex}]`));
    if (!Number.isFinite(item.height) || item.height <= 0) errors.push(`massing[${index}]: الارتفاع غير صالح.`);
  });
  layout.spaces.forEach((item, index) => {
    checkRing(item.coordinates, `spaces[${index}]`);
    item.holes.forEach((ring, holeIndex) => checkRing(ring, `spaces[${index}].holes[${holeIndex}]`));
  });
  return errors;
}
