"use client";

import { AnimatePresence, motion } from "framer-motion";
import { linkedListSpecSchema } from "@/lib/board/diagrams/linked-list";
import { DARK_INK, HIGHLIGHT, INK, PAPER, WRONG, wobbleRectPath } from "./svg-sketch";

export function LinkedListDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = linkedListSpecSchema.parse(rawSpec);
  const nodeW = 88;
  const nodeH = 40;
  const gap = 40;
  const padX = 24;
  const topY = 48;
  const n = Math.max(1, spec.nodes.length);
  const width = Math.max(360, padX * 2 + n * (nodeW + gap));
  const height = spec.variant === "doubly" ? 136 : 120;
  const duration = reducedMotion ? 0 : 0.35;

  const indexById = new Map(spec.nodes.map((node, idx) => [node.id, idx]));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${spec.variant} linked list diagram`}
      className="h-auto w-full max-w-full"
    >
      {/* Pointers (fanned horizontally when multiple pointers share a node) */}
      {(() => {
        const groups = new Map<string, string[]>();
        for (const ptr of spec.pointers) {
          if (!ptr.targetId || !indexById.has(ptr.targetId)) continue;
          const list = groups.get(ptr.targetId) ?? [];
          list.push(ptr.name);
          groups.set(ptr.targetId, list);
        }

        return spec.pointers.map((ptr) => {
          if (!ptr.targetId || !indexById.has(ptr.targetId)) return null;
          const targetIdx = indexById.get(ptr.targetId)!;
          const group = groups.get(ptr.targetId) ?? [ptr.name];
          const slotIdx = group.indexOf(ptr.name);
          const offsetX = (slotIdx - (group.length - 1) / 2) * 32;
          const cx = padX + targetIdx * (nodeW + gap) + nodeW / 2 + offsetX;
          const yLabel = 18;
          return (
            <motion.g key={ptr.name} animate={{ x: cx }} initial={false} transition={{ duration }}>
              <text
                x={0}
                y={yLabel}
                textAnchor="middle"
                fill={ptr.name === "prev" ? WRONG : INK}
                fontSize="15"
                fontWeight="700"
                className="font-hand"
              >
                {ptr.name}
              </text>
              <line
                x1={0}
                y1={yLabel + 4}
                x2={0}
                y2={topY - 6}
                stroke={ptr.name === "prev" ? WRONG : INK}
                strokeWidth={1.6}
              />
              <path
                d={`M -4 ${topY - 10} L 0 ${topY - 5} L 4 ${topY - 10}`}
                fill="none"
                stroke={ptr.name === "prev" ? WRONG : INK}
                strokeWidth={1.6}
              />
            </motion.g>
          );
        });
      })()}

      {/* Next / Prev edges */}
      {spec.nodes.map((node, idx) => {
        const x1 = padX + idx * (nodeW + gap);
        const midY = topY + nodeH / 2;

        const nextIdx = node.nextId ? indexById.get(node.nextId) : undefined;
        const prevIdx =
          spec.variant === "doubly" && node.prevId ? indexById.get(node.prevId) : undefined;

        return (
          <g key={`edges-${node.id}`}>
            {nextIdx !== undefined && (
              <motion.g initial={false} animate={{ opacity: 1 }} transition={{ duration }}>
                {nextIdx > idx ? (
                  <>
                    <line
                      x1={x1 + nodeW}
                      y1={midY - (spec.variant === "doubly" ? 5 : 0)}
                      x2={padX + nextIdx * (nodeW + gap) - 4}
                      y2={midY - (spec.variant === "doubly" ? 5 : 0)}
                      stroke={INK}
                      strokeWidth={2}
                    />
                    <path
                      d={`M ${padX + nextIdx * (nodeW + gap) - 9} ${midY - (spec.variant === "doubly" ? 9 : 4)} L ${padX + nextIdx * (nodeW + gap) - 3} ${midY - (spec.variant === "doubly" ? 5 : 0)} L ${padX + nextIdx * (nodeW + gap) - 9} ${midY - (spec.variant === "doubly" ? 1 : -4)}`}
                      fill="none"
                      stroke={INK}
                      strokeWidth={2}
                    />
                  </>
                ) : (
                  // Reversed link curves cleanly below nodes
                  <>
                    <path
                      d={`M ${x1 + nodeW - 12} ${topY + nodeH} Q ${(x1 + padX + nextIdx * (nodeW + gap) + nodeW / 2) / 2} ${topY + nodeH + 28}, ${padX + nextIdx * (nodeW + gap) + nodeW - 12} ${topY + nodeH + 3}`}
                      fill="none"
                      stroke={WRONG}
                      strokeWidth={2}
                    />
                    <path
                      d={`M ${padX + nextIdx * (nodeW + gap) + nodeW - 18} ${topY + nodeH + 9} L ${padX + nextIdx * (nodeW + gap) + nodeW - 12} ${topY + nodeH + 2} L ${padX + nextIdx * (nodeW + gap) + nodeW - 7} ${topY + nodeH + 10}`}
                      fill="none"
                      stroke={WRONG}
                      strokeWidth={2}
                    />
                  </>
                )}
              </motion.g>
            )}

            {prevIdx !== undefined && prevIdx < idx && (
              <g>
                <line
                  x1={x1}
                  y1={midY + 7}
                  x2={padX + prevIdx * (nodeW + gap) + nodeW + 4}
                  y2={midY + 7}
                  stroke="#64748B"
                  strokeWidth={1.6}
                  strokeDasharray="4 2"
                />
                <path
                  d={`M ${padX + prevIdx * (nodeW + gap) + nodeW + 9} ${midY + 3} L ${padX + prevIdx * (nodeW + gap) + nodeW + 3} ${midY + 7} L ${padX + prevIdx * (nodeW + gap) + nodeW + 9} ${midY + 11}`}
                  fill="none"
                  stroke="#64748B"
                  strokeWidth={1.6}
                />
              </g>
            )}
          </g>
        );
      })}

      {/* Nodes */}
      <AnimatePresence>
        {spec.nodes.map((node, idx) => {
          const x = padX + idx * (nodeW + gap);
          return (
            <motion.g
              key={node.id}
              initial={reducedMotion ? false : { opacity: 0, scale: 0.85, x, y: topY }}
              animate={{ opacity: 1, scale: 1, x, y: topY }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.7 }}
              transition={{ duration }}
            >
              <path
                d={wobbleRectPath(0, 0, nodeW, nodeH, idx + 3)}
                fill={node.highlight ? HIGHLIGHT : PAPER}
                stroke={INK}
                strokeWidth={2}
              />
              <line
                x1={nodeW - 24}
                y1={2}
                x2={nodeW - 24}
                y2={nodeH - 2}
                stroke={INK}
                strokeWidth={1.4}
              />
              <text
                x={(nodeW - 24) / 2}
                y={nodeH / 2 + 6}
                textAnchor="middle"
                fill={DARK_INK}
                fontSize="19"
                fontWeight="700"
                className="font-hand"
              >
                {String(node.value)}
              </text>
              <circle cx={nodeW - 12} cy={nodeH / 2} r={3} fill={node.nextId ? INK : "#94A3B8"} />
              {node.nextId === null && (
                <text
                  x={nodeW + 10}
                  y={nodeH / 2 + 4}
                  fill="#64748B"
                  fontSize="11"
                  className="font-mono"
                >
                  null
                </text>
              )}
            </motion.g>
          );
        })}
      </AnimatePresence>
    </svg>
  );
}
