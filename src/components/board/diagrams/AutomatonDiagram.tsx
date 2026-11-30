"use client";

import { motion } from "framer-motion";
import { automatonSpecSchema } from "@/lib/board/diagrams/automaton";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER } from "./svg-sketch";

export function AutomatonDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = automatonSpecSchema.parse(rawSpec);
  const n = Math.max(1, spec.states.length);
  const width = Math.max(440, n * 128 + 64);
  const height = 216;
  const duration = reducedMotion ? 0 : 0.35;

  const pos: Record<string, { x: number; y: number }> = {};
  spec.states.forEach((state, idx) => {
    pos[state.id] = {
      x: state.x ?? 80 + idx * 128,
      y: state.y ?? 112,
    };
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${spec.variant} automaton diagram`}
      className="h-auto w-full max-w-full"
    >
      <defs>
        <marker
          id="dfa-arrow"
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
          id="dfa-arrow-active"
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

      <text x={16} y={24} fill={INK} fontSize="13" fontWeight="700" className="font-mono">
        {spec.variant}
      </text>

      {/* Transitions */}
      {spec.transitions.map((tr, idx) => {
        const p1 = pos[tr.from];
        const p2 = pos[tr.to];
        if (!p1 || !p2) return null;

        const isHighlighted =
          spec.highlightedTransition?.from === tr.from &&
          spec.highlightedTransition?.to === tr.to &&
          (!spec.highlightedTransition.symbol || spec.highlightedTransition.symbol === tr.symbol);

        const stroke = isHighlighted ? CORRECT : INK;

        if (tr.from === tr.to) {
          // Self-loop above state
          const path = `M ${p1.x - 10} ${p1.y - 22} C ${p1.x - 24} ${p1.y - 68}, ${p1.x + 24} ${p1.y - 68}, ${p1.x + 10} ${p1.y - 24}`;
          return (
            <g key={`tr-${idx}`}>
              <motion.path
                d={path}
                fill="none"
                stroke={stroke}
                strokeWidth={isHighlighted ? 2.8 : 1.8}
                markerEnd={isHighlighted ? "url(#dfa-arrow-active)" : "url(#dfa-arrow)"}
                transition={{ duration }}
              />
              <text
                x={p1.x}
                y={p1.y - 60}
                textAnchor="middle"
                fill={stroke}
                fontSize="14"
                fontWeight="700"
                className="font-mono"
              >
                {tr.symbol}
              </text>
            </g>
          );
        }

        const goForward = p2.x >= p1.x;
        const curveOffset = goForward ? -26 : 34;
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2 + curveOffset;
        const sx = p1.x + (goForward ? 24 : -24);
        const sy = p1.y + (goForward ? -6 : 6);
        const ex = p2.x + (goForward ? -26 : 26);
        const ey = p2.y + (goForward ? -6 : 6);

        return (
          <g key={`tr-${idx}`}>
            <motion.path
              d={`M ${sx} ${sy} Q ${mx} ${my}, ${ex} ${ey}`}
              fill="none"
              stroke={stroke}
              strokeWidth={isHighlighted ? 3 : 1.8}
              markerEnd={isHighlighted ? "url(#dfa-arrow-active)" : "url(#dfa-arrow)"}
              transition={{ duration }}
            />
            <text
              x={mx}
              y={my + (goForward ? -4 : 14)}
              textAnchor="middle"
              fill={stroke}
              fontSize="14"
              fontWeight="700"
              className="font-mono"
            >
              {tr.symbol}
            </text>
          </g>
        );
      })}

      {/* States */}
      {spec.states.map((state) => {
        const p = pos[state.id];
        if (!p) return null;
        const isCurrent = spec.currentStateIds.includes(state.id);

        return (
          <g key={state.id} transform={`translate(${p.x}, ${p.y})`}>
            {state.isStart && (
              <line
                x1={-52}
                y1={0}
                x2={-28}
                y2={0}
                stroke={INK}
                strokeWidth={2}
                markerEnd="url(#dfa-arrow)"
              />
            )}
            <motion.circle
              cx={0}
              cy={0}
              r={24}
              animate={{ fill: isCurrent ? HIGHLIGHT : PAPER }}
              transition={{ duration }}
              stroke={isCurrent ? CORRECT : INK}
              strokeWidth={isCurrent ? 2.8 : 2}
            />
            {state.isAccept && (
              <circle cx={0} cy={0} r={19} fill="none" stroke={INK} strokeWidth={1.6} />
            )}
            <text
              x={0}
              y={5}
              textAnchor="middle"
              fill={DARK_INK}
              fontSize="16"
              fontWeight="700"
              className="font-hand"
            >
              {state.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
