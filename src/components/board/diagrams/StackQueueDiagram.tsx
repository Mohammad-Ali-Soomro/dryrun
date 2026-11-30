"use client";

import { AnimatePresence, motion } from "framer-motion";
import { stackQueueSpecSchema } from "@/lib/board/diagrams/stack-queue";
import { DARK_INK, HIGHLIGHT, INK, PAPER, wobbleRectPath } from "./svg-sketch";

export function StackQueueDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = stackQueueSpecSchema.parse(rawSpec);
  const duration = reducedMotion ? 0 : 0.32;

  if (spec.variant === "stack") {
    const slotH = 38;
    const maxSlots = Math.max(4, spec.items.length);
    const height = maxSlots * slotH + 64;
    const width = 320;
    const baseY = height - 24;

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Stack diagram"
        className="h-auto w-full max-w-[360px]"
      >
        {/* U-shaped stack bucket */}
        <path
          d={`M 88 24 L 88 ${baseY} L 232 ${baseY} L 232 24`}
          fill="none"
          stroke={INK}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        {spec.lastOp && (
          <text
            x={160}
            y={16}
            textAnchor="middle"
            fill={INK}
            fontSize="15"
            fontWeight="700"
            className="font-hand"
          >
            {spec.lastOp}
          </text>
        )}
        <AnimatePresence>
          {spec.items.map((item, idx) => {
            const y = baseY - (idx + 1) * slotH - 4;
            return (
              <motion.g
                key={item.id}
                initial={reducedMotion ? false : { opacity: 0, x: 96, y: y - 28 }}
                animate={{ opacity: 1, x: 96, y }}
                exit={reducedMotion ? undefined : { opacity: 0, y: y - 28 }}
                transition={{ duration }}
              >
                <path
                  d={wobbleRectPath(0, 0, 128, slotH - 4, idx + 1)}
                  fill={item.highlight ? HIGHLIGHT : PAPER}
                  stroke={INK}
                  strokeWidth={1.8}
                />
                <text
                  x={64}
                  y={slotH / 2 + 3}
                  textAnchor="middle"
                  fill={DARK_INK}
                  fontSize="18"
                  fontWeight="700"
                  className="font-hand"
                >
                  {String(item.value)}
                </text>
              </motion.g>
            );
          })}
        </AnimatePresence>
        {spec.items.length > 0 && (
          <text
            x={248}
            y={baseY - spec.items.length * slotH + 16}
            fill={INK}
            fontSize="14"
            fontWeight="700"
            className="font-hand"
          >
            ← top
          </text>
        )}
      </svg>
    );
  }

  // Queue or Deque horizontal channel
  const cellW = 56;
  const n = Math.max(4, spec.items.length);
  const width = Math.max(360, n * cellW + 96);
  const height = 128;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${spec.variant} diagram`}
      className="h-auto w-full max-w-full"
    >
      <line x1={32} y1={36} x2={width - 32} y2={36} stroke={INK} strokeWidth={2.2} />
      <line x1={32} y1={88} x2={width - 32} y2={88} stroke={INK} strokeWidth={2.2} />
      <text x={32} y={24} fill={INK} fontSize="14" fontWeight="700" className="font-hand">
        front →
      </text>
      <text
        x={width - 32}
        y={24}
        textAnchor="end"
        fill={INK}
        fontSize="14"
        fontWeight="700"
        className="font-hand"
      >
        ← back
      </text>
      {spec.lastOp && (
        <text
          x={width / 2}
          y={114}
          textAnchor="middle"
          fill={INK}
          fontSize="15"
          fontWeight="700"
          className="font-hand"
        >
          {spec.lastOp}
        </text>
      )}
      <AnimatePresence>
        {spec.items.map((item, idx) => {
          const x = 44 + idx * cellW;
          return (
            <motion.g
              key={item.id}
              initial={reducedMotion ? false : { opacity: 0, scale: 0.85, x, y: 42 }}
              animate={{ opacity: 1, scale: 1, x, y: 42 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.7 }}
              transition={{ duration }}
            >
              <path
                d={wobbleRectPath(0, 0, cellW - 6, 40, idx + 2)}
                fill={item.highlight ? HIGHLIGHT : PAPER}
                stroke={INK}
                strokeWidth={1.8}
              />
              <text
                x={(cellW - 6) / 2}
                y={25}
                textAnchor="middle"
                fill={DARK_INK}
                fontSize="18"
                fontWeight="700"
                className="font-hand"
              >
                {String(item.value)}
              </text>
            </motion.g>
          );
        })}
      </AnimatePresence>
    </svg>
  );
}
