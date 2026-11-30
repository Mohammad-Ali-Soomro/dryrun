"use client";

import { motion } from "framer-motion";
import { computeSearchTreeLayout, searchTreeSpecSchema } from "@/lib/board/diagrams/search-tree";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER, WRONG } from "./svg-sketch";

export function SearchTreeDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = searchTreeSpecSchema.parse(rawSpec);
  const { positions, width, height } = computeSearchTreeLayout(spec);
  const duration = reducedMotion ? 0 : 0.36;
  const entries = Object.values(positions);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${spec.variant} search tree diagram`}
      className="h-auto w-full max-w-full"
    >
      {/* Edges */}
      {entries.map(({ node, x, y }) => {
        if (!node.parentId) return null;
        const parent = positions[node.parentId];
        if (!parent) return null;
        const mx = (parent.x + x) / 2;
        const my = (parent.y + y) / 2;

        return (
          <g key={`edge-${node.id}`}>
            <line
              x1={parent.x}
              y1={parent.y + 18}
              x2={x}
              y2={y - 18}
              stroke={node.pruned ? WRONG : node.selected ? CORRECT : INK}
              strokeWidth={node.selected ? 3 : 1.8}
              strokeDasharray={node.pruned ? "4 4" : undefined}
              strokeOpacity={node.pruned ? 0.55 : 1}
            />
            {node.pruned && (
              <motion.path
                d={`M ${mx - 8} ${my - 8} L ${mx + 8} ${my + 8} M ${mx + 8} ${my - 8} L ${mx - 8} ${my + 8}`}
                stroke={WRONG}
                strokeWidth={2.5}
                strokeLinecap="round"
                initial={reducedMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration }}
              />
            )}
          </g>
        );
      })}

      {/* Nodes */}
      {entries.map(({ node, x, y }) => {
        const fill = node.pruned
          ? "#FEE2E2"
          : node.selected
            ? "#BBF7D0"
            : node.value !== undefined
              ? HIGHLIGHT
              : PAPER;
        const stroke = node.pruned ? WRONG : node.selected ? CORRECT : INK;

        return (
          <g key={node.id} transform={`translate(${x}, ${y})`}>
            <circle
              cx={0}
              cy={0}
              r={20}
              fill={fill}
              stroke={stroke}
              strokeWidth={node.selected ? 2.8 : 2}
            />
            <text
              x={0}
              y={5}
              textAnchor="middle"
              fill={DARK_INK}
              fontSize="16"
              fontWeight="700"
              className="font-hand"
            >
              {node.value !== undefined ? String(node.value) : node.label}
            </text>

            {(node.alpha !== undefined || node.beta !== undefined) && (
              <text
                x={0}
                y={-26}
                textAnchor="middle"
                fill={INK}
                fontSize="11"
                fontWeight="600"
                className="font-mono"
              >
                α={node.alpha ?? "-∞"} β={node.beta ?? "+∞"}
              </text>
            )}

            {node.f !== undefined && (
              <text x={0} y={34} textAnchor="middle" fill={INK} fontSize="11" className="font-mono">
                f={node.f}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
