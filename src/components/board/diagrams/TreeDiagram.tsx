"use client";

import { motion } from "framer-motion";
import { computeTreeLayout, treeSpecSchema } from "@/lib/board/diagrams/tree";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER, WRONG, wobbleRectPath } from "./svg-sketch";

const FILL_BY_HIGHLIGHT: Record<string, string> = {
  none: PAPER,
  active: HIGHLIGHT,
  correct: "#BBF7D0",
  wrong: "#FECACA",
};

const STROKE_BY_HIGHLIGHT: Record<string, string> = {
  none: INK,
  active: INK,
  correct: CORRECT,
  wrong: WRONG,
};

export function TreeDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = treeSpecSchema.parse(rawSpec);
  const { positions, width, height } = computeTreeLayout(spec);
  const arrayBarHeight = spec.showArrayView ? 56 : 0;
  const totalHeight = height + arrayBarHeight;
  const duration = reducedMotion ? 0 : 0.4;
  const nodeEntries = Object.values(positions);

  return (
    <svg
      viewBox={`0 0 ${width} ${totalHeight}`}
      role="img"
      aria-label={`${spec.variant} tree diagram`}
      className="h-auto w-full max-w-full"
    >
      {/* Edges */}
      {nodeEntries.map(({ node, x, y }) => {
        const leftPos = node.leftId ? positions[node.leftId] : undefined;
        const rightPos = node.rightId ? positions[node.rightId] : undefined;
        return (
          <g key={`edges-${node.id}`}>
            {leftPos && (
              <motion.line
                animate={{ x1: x, y1: y + 18, x2: leftPos.x, y2: leftPos.y - 18 }}
                initial={false}
                transition={{ duration }}
                stroke={INK}
                strokeWidth={2}
                strokeLinecap="round"
              />
            )}
            {rightPos && (
              <motion.line
                animate={{ x1: x, y1: y + 18, x2: rightPos.x, y2: rightPos.y - 18 }}
                initial={false}
                transition={{ duration }}
                stroke={INK}
                strokeWidth={2}
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}

      {/* Nodes */}
      {nodeEntries.map(({ node, x, y }) => (
        <motion.g
          key={node.id}
          animate={{ x, y, opacity: 1 }}
          initial={reducedMotion ? false : { x, y, opacity: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 22, duration }}
        >
          <circle
            cx={0}
            cy={0}
            r={20}
            fill={FILL_BY_HIGHLIGHT[node.highlight] ?? PAPER}
            stroke={STROKE_BY_HIGHLIGHT[node.highlight] ?? INK}
            strokeWidth={2.2}
          />
          <text
            x={0}
            y={6}
            textAnchor="middle"
            fill={DARK_INK}
            fontSize="18"
            fontWeight="700"
            className="font-hand"
          >
            {String(node.value)}
          </text>
          {node.visitOrder !== undefined && (
            <g transform="translate(16, -16)">
              <circle cx={0} cy={0} r={9} fill={CORRECT} />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fill={PAPER}
                fontSize="10"
                fontWeight="700"
                className="font-mono"
              >
                {node.visitOrder}
              </text>
            </g>
          )}
        </motion.g>
      ))}

      {/* Optional Heap array view */}
      {spec.showArrayView && spec.nodes.length > 0 && (
        <g transform={`translate(24, ${height})`}>
          <text x={0} y={12} fill="#475569" fontSize="11" className="font-mono">
            Heap array:
          </text>
          {spec.nodes.map((node, idx) => (
            <g key={`heap-${node.id}`} transform={`translate(${idx * 40}, 20)`}>
              <path
                d={wobbleRectPath(0, 0, 36, 28, idx + 1)}
                fill={FILL_BY_HIGHLIGHT[node.highlight] ?? PAPER}
                stroke={INK}
                strokeWidth={1.5}
              />
              <text
                x={18}
                y={19}
                textAnchor="middle"
                fill={DARK_INK}
                fontSize="15"
                fontWeight="700"
                className="font-hand"
              >
                {String(node.value)}
              </text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
