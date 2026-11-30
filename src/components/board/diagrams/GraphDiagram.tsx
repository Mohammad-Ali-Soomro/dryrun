"use client";

import { motion } from "framer-motion";
import { computeGraphPositions, graphSpecSchema } from "@/lib/board/diagrams/graph";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER, WRONG } from "./svg-sketch";

export function GraphDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = graphSpecSchema.parse(rawSpec);
  const width = 560;
  const height = 280;
  const pos = computeGraphPositions(spec, width, height);
  const duration = reducedMotion ? 0 : 0.35;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Graph diagram"
      className="h-auto w-full max-w-full"
    >
      <defs>
        <marker
          id="graph-arrow-ink"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 8 5 L 0 9 z" fill={INK} />
        </marker>
        <marker
          id="graph-arrow-green"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 8 5 L 0 9 z" fill={CORRECT} />
        </marker>
      </defs>

      {/* Edges */}
      {spec.edges.map((edge, idx) => {
        const p1 = pos[edge.from];
        const p2 = pos[edge.to];
        if (!p1 || !p2) return null;

        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const r = 22;
        const x1 = p1.x + (dx / len) * r;
        const y1 = p1.y + (dy / len) * r;
        const x2 = p2.x - (dx / len) * (r + (spec.directed ? 4 : 0));
        const y2 = p2.y - (dy / len) * (r + (spec.directed ? 4 : 0));
        const mx = x1 + (x2 - x1) * 0.36;
        const my = y1 + (y2 - y1) * 0.36;

        const stroke =
          edge.state === "tree" || edge.state === "relaxed"
            ? CORRECT
            : edge.state === "rejected"
              ? WRONG
              : INK;

        return (
          <g key={`${edge.from}-${edge.to}-${idx}`}>
            <motion.line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={stroke}
              strokeWidth={edge.state === "default" ? 2 : 3}
              strokeDasharray={edge.state === "rejected" ? "5 4" : undefined}
              strokeOpacity={edge.state === "rejected" ? 0.65 : 1}
              markerEnd={
                spec.directed
                  ? edge.state === "tree" || edge.state === "relaxed"
                    ? "url(#graph-arrow-green)"
                    : "url(#graph-arrow-ink)"
                  : undefined
              }
              transition={{ duration }}
            />
            {(edge.weight !== undefined || edge.oldDistLabel) && (
              <g transform={`translate(${mx}, ${my - 8})`}>
                <rect
                  x={-20}
                  y={-11}
                  width={40}
                  height={16}
                  rx={6}
                  fill={edge.state === "relaxed" ? HIGHLIGHT : PAPER}
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  fill={edge.state === "rejected" ? WRONG : DARK_INK}
                  fontSize="12"
                  fontWeight="700"
                  className="font-mono"
                >
                  {edge.oldDistLabel ?? edge.weight}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Nodes */}
      {spec.nodes.map((node) => {
        const p = pos[node.id];
        if (!p) return null;
        const fill =
          node.state === "visited" ? "#BBF7D0" : node.state === "queued" ? HIGHLIGHT : PAPER;
        const stroke = node.state === "visited" ? CORRECT : INK;

        return (
          <motion.g
            key={node.id}
            animate={{ x: p.x, y: p.y }}
            initial={false}
            transition={{ duration }}
          >
            <circle cx={0} cy={0} r={22} fill={fill} stroke={stroke} strokeWidth={2.2} />
            <text
              x={0}
              y={5}
              textAnchor="middle"
              fill={DARK_INK}
              fontSize="18"
              fontWeight="700"
              className="font-hand"
            >
              {node.label ?? node.id}
            </text>
            {node.distance !== undefined && (
              <g transform="translate(0, -29)">
                <rect x={-18} y={-10} width={36} height={16} rx={8} fill={INK} />
                <text
                  x={0}
                  y={2}
                  textAnchor="middle"
                  fill={PAPER}
                  fontSize="11"
                  fontWeight="700"
                  className="font-mono"
                >
                  {String(node.distance)}
                </text>
              </g>
            )}
          </motion.g>
        );
      })}
    </svg>
  );
}
