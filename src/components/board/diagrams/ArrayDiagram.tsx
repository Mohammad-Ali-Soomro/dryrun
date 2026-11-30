"use client";

import { motion } from "framer-motion";
import { normalizeArraySpec } from "@/lib/board/diagrams/array";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER, WRONG, wobbleRectPath } from "./svg-sketch";

const HIGHLIGHT_FILL: Record<string, string> = {
  highlight: HIGHLIGHT,
  green: "#BBF7D0",
  red: "#FECACA",
  ink: "#DBEAFE",
};

const POINTER_COLOR: Record<string, string> = {
  ink: INK,
  red: WRONG,
  green: CORRECT,
};

export function ArrayDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = normalizeArraySpec(rawSpec);
  const n = Math.max(1, spec.values.length);
  const cellW = 56;
  const cellH = 48;
  const padX = 24;
  const topY = spec.pointers.length > 0 ? 48 : 24;
  const width = Math.max(320, padX * 2 + n * cellW);
  const height = topY + cellH + (spec.showIndices ? 32 : 16);
  const duration = reducedMotion ? 0 : 0.36;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Array diagram"
      className="h-auto w-full max-w-full"
    >
      {/* Sorted / shaded range backdrop */}
      {spec.sortedRange && (
        <motion.rect
          x={padX + spec.sortedRange.start * cellW - 4}
          y={topY - 4}
          width={(spec.sortedRange.end - spec.sortedRange.start + 1) * cellW + 8}
          height={cellH + 8}
          rx={8}
          fill="#DCFCE7"
          stroke={CORRECT}
          strokeWidth={1.5}
          strokeDasharray="4 3"
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration }}
        />
      )}

      {/* Pointers above cells */}
      {spec.pointers.map((ptr, idx) => {
        const cx = padX + ptr.index * cellW + cellW / 2;
        const color = POINTER_COLOR[ptr.color ?? "ink"] ?? INK;
        const labelY = 16 + (idx % 2) * 12;
        return (
          <motion.g
            key={ptr.name}
            animate={{ x: cx }}
            initial={false}
            transition={{ type: "spring", stiffness: 260, damping: 24, duration }}
          >
            <text
              x={0}
              y={labelY}
              textAnchor="middle"
              fill={color}
              fontSize="16"
              fontWeight="700"
              className="font-hand"
            >
              {ptr.name}
            </text>
            <line
              x1={0}
              y1={labelY + 4}
              x2={0}
              y2={topY - 6}
              stroke={color}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <path
              d={`M -4 ${topY - 11} L 0 ${topY - 5} L 4 ${topY - 11}`}
              fill="none"
              stroke={color}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
          </motion.g>
        );
      })}

      {/* Cells (keyed by itemId so swaps smoothly slide horizontally) */}
      {spec.values.map((val, idx) => {
        const itemId = spec.itemIds?.[idx] ?? `cell-${idx}`;
        const hl = spec.highlights.find((h) => h.index === idx);
        const fill = hl ? (HIGHLIGHT_FILL[hl.color] ?? HIGHLIGHT) : PAPER;
        const targetX = padX + idx * cellW;

        return (
          <motion.g
            key={itemId}
            animate={{ x: targetX, y: topY }}
            initial={false}
            transition={{ type: "spring", stiffness: 240, damping: 24, duration }}
          >
            <path
              d={wobbleRectPath(2, 0, cellW - 4, cellH, idx + 1)}
              fill={fill}
              stroke={INK}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            <text
              x={cellW / 2}
              y={cellH / 2 + 6}
              textAnchor="middle"
              fill={DARK_INK}
              fontSize="20"
              fontWeight="700"
              className="font-hand"
            >
              {String(val)}
            </text>
          </motion.g>
        );
      })}

      {/* Indices */}
      {spec.showIndices &&
        spec.values.map((_, idx) => (
          <text
            key={`idx-${idx}`}
            x={padX + idx * cellW + cellW / 2}
            y={topY + cellH + 20}
            textAnchor="middle"
            fill="#64748B"
            fontSize="12"
            className="font-mono"
          >
            {idx}
          </text>
        ))}
    </svg>
  );
}
