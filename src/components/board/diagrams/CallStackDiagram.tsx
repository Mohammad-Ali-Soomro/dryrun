"use client";

import { AnimatePresence, motion } from "framer-motion";
import { callStackSpecSchema } from "@/lib/board/diagrams/call-stack";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER, wobbleRectPath } from "./svg-sketch";

export function CallStackDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = callStackSpecSchema.parse(rawSpec);
  const frameH = 64;
  const gap = 8;
  const width = 440;
  const count = Math.max(1, spec.frames.length);
  const height = Math.max(160, count * (frameH + gap) + 48);
  const duration = reducedMotion ? 0 : 0.32;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Recursion call stack diagram"
      className="h-auto w-full max-w-[480px]"
    >
      <text x={24} y={24} fill={INK} fontSize="14" fontWeight="700" className="font-mono">
        CALL STACK (top ↓)
      </text>

      <AnimatePresence>
        {[...spec.frames].reverse().map((frame, idx) => {
          const y = 36 + idx * (frameH + gap);
          const isTop = idx === 0;
          const localsStr = Object.entries(frame.locals)
            .map(([k, v]) => `${k}=${v}`)
            .join(", ");

          return (
            <motion.g
              key={frame.id}
              initial={reducedMotion ? false : { opacity: 0, x: 24, y: y - 16 }}
              animate={{ opacity: 1, x: 24, y }}
              exit={reducedMotion ? undefined : { opacity: 0, y: y - 16 }}
              transition={{ duration }}
            >
              <path
                d={wobbleRectPath(0, 0, 392, frameH, idx + 1)}
                fill={frame.returnValue !== undefined ? "#DCFCE7" : isTop ? HIGHLIGHT : PAPER}
                stroke={frame.returnValue !== undefined ? CORRECT : INK}
                strokeWidth={isTop ? 2.4 : 1.6}
              />
              <text x={14} y={24} fill={INK} fontSize="14" fontWeight="700" className="font-mono">
                {frame.fnName}({frame.args})
              </text>
              <text x={14} y={48} fill={DARK_INK} fontSize="16" className="font-hand">
                {localsStr || "no locals"}
              </text>
              {frame.returnValue !== undefined && (
                <g transform="translate(278, 18)">
                  <rect x={0} y={0} width={100} height={26} rx={13} fill={CORRECT} />
                  <text
                    x={50}
                    y={17}
                    textAnchor="middle"
                    fill={PAPER}
                    fontSize="12"
                    fontWeight="700"
                    className="font-mono"
                  >
                    ret {String(frame.returnValue)}
                  </text>
                </g>
              )}
            </motion.g>
          );
        })}
      </AnimatePresence>
    </svg>
  );
}
