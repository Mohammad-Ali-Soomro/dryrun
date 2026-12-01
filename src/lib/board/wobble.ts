import type { AnnotationKind, InkColor } from "./ops";

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WobbleAnnotationGeometry {
  paths: string[];
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  strokeLinecap: "round" | "butt";
  notePosition: { x: number; y: number };
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildWobblyLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  amplitude = 2.2,
  segments = 6,
): string {
  const parts: string[] = [`M ${round1(x1)} ${round1(y1)}`];
  for (let i = 1; i <= segments; i++) {
    const tPrev = (i - 0.5) / segments;
    const t = i / segments;
    const cx = x1 + (x2 - x1) * tPrev + (rng() - 0.5) * amplitude;
    const cy = y1 + (y2 - y1) * tPrev + (rng() - 0.5) * amplitude * 1.4;
    const ex = x1 + (x2 - x1) * t;
    const ey = y1 + (y2 - y1) * t + (i < segments ? (rng() - 0.5) * amplitude : 0);
    parts.push(`Q ${round1(cx)} ${round1(cy)}, ${round1(ex)} ${round1(ey)}`);
  }
  return parts.join(" ");
}

function resolveAnnotationColor(kind: AnnotationKind, color?: InkColor): string {
  if (color === "red") return "#DC2626";
  if (color === "green") return "#16A34A";
  if (color === "ink") return "#1F3A8A";
  if (kind === "strike" || kind === "arrow") return "#DC2626";
  if (kind === "highlight") return "#FDE68A";
  return "#1F3A8A";
}

/**
 * Generates deterministic hand-drawn SVG path(s) with organic wobble for
 * board annotations relative to the paper overlay coordinates.
 */
export function buildAnnotationGeometry(
  id: string,
  kind: AnnotationKind,
  rect: RectBox,
  maxWidth?: number,
  color?: InkColor,
): WobbleAnnotationGeometry {
  const rng = makeRng(id);
  const { x, y, width, height } = rect;
  const strokeColor = resolveAnnotationColor(kind, color);

  switch (kind) {
    case "underline": {
      const lineY = y + height + 3;
      const path = buildWobblyLine(x - 2, lineY, x + width + 2, lineY, rng, 2.4, 7);
      return {
        paths: [path],
        strokeColor,
        strokeWidth: 2.5,
        strokeOpacity: 0.9,
        strokeLinecap: "round",
        notePosition: { x: x + width + 10, y: lineY - 4 },
      };
    }

    case "strike": {
      const midY = y + height * 0.52;
      const path = buildWobblyLine(x - 4, midY + 1, x + width + 4, midY - 1, rng, 2.6, 6);
      return {
        paths: [path],
        strokeColor,
        strokeWidth: 2.6,
        strokeOpacity: 0.92,
        strokeLinecap: "round",
        notePosition: { x: x + width + 10, y: midY },
      };
    }

    case "highlight": {
      const midY = y + height * 0.52;
      const path = buildWobblyLine(x - 4, midY, x + width + 4, midY, rng, 1.5, 5);
      return {
        paths: [path],
        strokeColor,
        strokeWidth: Math.max(14, Math.min(28, height * 0.82)),
        strokeOpacity: 0.55,
        strokeLinecap: "round",
        notePosition: { x: x + width + 10, y: midY - 2 },
      };
    }

    case "circle": {
      const padX = 8;
      const padY = 5;
      const cx = x + width / 2;
      const cy = y + height / 2;
      const rx = width / 2 + padX;
      const ry = height / 2 + padY;
      const steps = 16;
      const pts: { px: number; py: number }[] = [];
      for (let i = 0; i <= steps + 1; i++) {
        const angle = (i / steps) * Math.PI * 2 - 0.15;
        const wobbleX = (rng() - 0.5) * 3.5;
        const wobbleY = (rng() - 0.5) * 2.8;
        pts.push({
          px: cx + Math.cos(angle) * rx + wobbleX,
          py: cy + Math.sin(angle) * ry + wobbleY,
        });
      }
      const d = pts
        .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${round1(pt.px)} ${round1(pt.py)}`)
        .join(" ");
      return {
        paths: [d],
        strokeColor,
        strokeWidth: 2.3,
        strokeOpacity: 0.9,
        strokeLinecap: "round",
        notePosition: { x: x + width + 14, y: cy },
      };
    }

    case "arrow": {
      const fitsRight = maxWidth === undefined || x + width + 64 <= maxWidth;
      if (fitsRight) {
        const tipX = x + width + 6;
        const tipY = y + height * 0.5;
        const startX = tipX + 42;
        const startY = tipY - 22;
        const ctrlX = tipX + 24 + (rng() - 0.5) * 4;
        const ctrlY = tipY - 24 + (rng() - 0.5) * 4;
        const shaft = `M ${round1(startX)} ${round1(startY)} Q ${round1(ctrlX)} ${round1(ctrlY)}, ${round1(tipX)} ${round1(tipY)}`;
        const head = `M ${round1(tipX + 9)} ${round1(tipY - 6)} L ${round1(tipX)} ${round1(tipY)} L ${round1(tipX + 8)} ${round1(tipY + 7)}`;
        return {
          paths: [shaft, head],
          strokeColor,
          strokeWidth: 2.4,
          strokeOpacity: 0.95,
          strokeLinecap: "round",
          notePosition: { x: startX + 6, y: startY - 4 },
        };
      }

      // On narrow mobile viewports, point upward from below-right inside the paper margin
      const tipX = Math.min(x + width * 0.72, (maxWidth ?? x + width) - 24);
      const tipY = y + height + 3;
      const startX = Math.max(x + 24, tipX - 28);
      const startY = tipY + 26;
      const ctrlX = tipX - 18 + (rng() - 0.5) * 4;
      const ctrlY = tipY + 18 + (rng() - 0.5) * 4;
      const shaft = `M ${round1(startX)} ${round1(startY)} Q ${round1(ctrlX)} ${round1(ctrlY)}, ${round1(tipX)} ${round1(tipY)}`;
      const head = `M ${round1(tipX - 8)} ${round1(tipY + 7)} L ${round1(tipX)} ${round1(tipY)} L ${round1(tipX + 5)} ${round1(tipY + 9)}`;
      return {
        paths: [shaft, head],
        strokeColor,
        strokeWidth: 2.4,
        strokeOpacity: 0.95,
        strokeLinecap: "round",
        notePosition: { x: Math.max(16, startX - 4), y: startY + 16 },
      };
    }
  }
}
