import getStroke from "perfect-freehand";

export type StrokePoint = [x: number, y: number, pressure: number];

export interface StudentStroke {
  id: string;
  points: StrokePoint[];
  color: string;
  width: number;
  createdAt: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface CropTransform {
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  outputWidth: number;
  outputHeight: number;
  scale: number;
}

export function filterStrokesSincePrompt(
  strokes: readonly StudentStroke[],
  lastPromptAt: number,
): StudentStroke[] {
  return strokes.filter((stroke) => stroke.createdAt >= lastPromptAt);
}

export function computeStrokesBoundingBox(strokes: readonly StudentStroke[]): BoundingBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasPoint = false;

  for (const stroke of strokes) {
    const pad = stroke.width / 2;
    for (const [x, y] of stroke.points) {
      hasPoint = true;
      if (x - pad < minX) minX = x - pad;
      if (y - pad < minY) minY = y - pad;
      if (x + pad > maxX) maxX = x + pad;
      if (y + pad > maxY) maxY = y + pad;
    }
  }

  if (!hasPoint) {
    return null;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function computeCropTransform(
  bbox: BoundingBox,
  padding = 24,
  maxLongSide = 1024,
): CropTransform {
  const cropX = bbox.minX - padding;
  const cropY = bbox.minY - padding;
  const cropW = Math.max(1, bbox.width + padding * 2);
  const cropH = Math.max(1, bbox.height + padding * 2);
  const longSide = Math.max(cropW, cropH);
  const scale = longSide > maxLongSide ? maxLongSide / longSide : 1;

  return {
    cropX,
    cropY,
    cropW,
    cropH,
    outputWidth: Math.max(1, Math.round(cropW * scale)),
    outputHeight: Math.max(1, Math.round(cropH * scale)),
    scale,
  };
}

function distSqPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return (px - ax) ** 2 + (py - ay) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

/**
 * Returns the top-most stroke id hit by (x, y) within hitRadius, or null.
 */
export function findHitStrokeId(
  strokes: readonly StudentStroke[],
  x: number,
  y: number,
  hitRadius = 10,
): string | null {
  for (let s = strokes.length - 1; s >= 0; s--) {
    const stroke = strokes[s]!;
    const thresholdSq = (hitRadius + stroke.width / 2) ** 2;
    const pts = stroke.points;
    if (pts.length === 0) continue;

    if (pts.length === 1) {
      const [px, py] = pts[0]!;
      if ((x - px) ** 2 + (y - py) ** 2 <= thresholdSq) {
        return stroke.id;
      }
      continue;
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[i + 1]!;
      if (distSqPointToSegment(x, y, ax, ay, bx, by) <= thresholdSq) {
        return stroke.id;
      }
    }
  }

  return null;
}

export function getSvgPathFromStroke(points: number[][]): string {
  if (points.length === 0) {
    return "";
  }
  if (points.length === 1) {
    const [x, y] = points[0]!;
    return `M ${x.toFixed(2)} ${y.toFixed(2)} Z`;
  }

  const d: (string | number)[] = ["M", points[0]![0]!.toFixed(2), points[0]![1]!.toFixed(2), "Q"];
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[(i + 1) % points.length]!;
    d.push(x0.toFixed(2), y0.toFixed(2), ((x0 + x1) / 2).toFixed(2), ((y0 + y1) / 2).toFixed(2));
  }
  d.push("Z");
  return d.join(" ");
}

export function buildFreehandPath(
  points: readonly StrokePoint[],
  width: number,
  simulatePressure = false,
): string {
  if (points.length === 0) return "";
  const outline = getStroke(points as [number, number, number][], {
    size: width * 2.2,
    thinning: 0.55,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure,
  });
  return getSvgPathFromStroke(outline);
}
