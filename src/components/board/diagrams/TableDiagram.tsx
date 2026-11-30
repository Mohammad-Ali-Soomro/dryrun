"use client";

import { motion } from "framer-motion";
import { tableSpecSchema } from "@/lib/board/diagrams/table";
import { DARK_INK, HIGHLIGHT, INK, PAPER, wobbleLinePath } from "./svg-sketch";

const CELL_FILL: Record<string, string> = {
  highlight: HIGHLIGHT,
  green: "#BBF7D0",
  red: "#FECACA",
  ink: "#DBEAFE",
};

export function TableDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = tableSpecSchema.parse(rawSpec);
  const cols = Math.max(1, spec.headers.length);
  const hasRowLabels = Boolean(spec.rowLabels && spec.rowLabels.length > 0);
  const labelW = hasRowLabels ? 80 : 0;
  const colW = 72;
  const rowH = 40;
  const padX = 16;
  const topY = spec.title ? 32 : 16;
  const width = Math.max(320, padX * 2 + labelW + cols * colW);
  const height = topY + (spec.rows.length + 1) * rowH + 16;
  const duration = reducedMotion ? 0 : 0.3;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={spec.title ?? "Table diagram"}
      className="h-auto w-full max-w-full"
    >
      {spec.title && (
        <text x={padX} y={20} fill={INK} fontSize="17" fontWeight="700" className="font-hand">
          {spec.title}
        </text>
      )}

      {/* Header row */}
      <g transform={`translate(${padX + labelW}, ${topY})`}>
        {spec.headers.map((header, cIdx) => (
          <g key={`hdr-${cIdx}`} transform={`translate(${cIdx * colW}, 0)`}>
            <rect
              x={0}
              y={0}
              width={colW}
              height={rowH}
              fill="#EFECE2"
              stroke={INK}
              strokeWidth={1.5}
            />
            <text
              x={colW / 2}
              y={rowH / 2 + 5}
              textAnchor="middle"
              fill={INK}
              fontSize="13"
              fontWeight="700"
              className="font-mono"
            >
              {header}
            </text>
          </g>
        ))}
      </g>

      {/* Body rows */}
      {spec.rows.map((row, rIdx) => {
        const y = topY + (rIdx + 1) * rowH;
        const rowHighlighted = spec.highlightedRows.includes(rIdx);
        return (
          <g key={`row-${rIdx}`} transform={`translate(${padX}, ${y})`}>
            {hasRowLabels && (
              <g>
                <rect
                  x={0}
                  y={0}
                  width={labelW}
                  height={rowH}
                  fill={rowHighlighted ? "#FEF3C7" : "#F5F2E9"}
                  stroke={INK}
                  strokeWidth={1.4}
                />
                <text
                  x={labelW / 2}
                  y={rowH / 2 + 5}
                  textAnchor="middle"
                  fill={INK}
                  fontSize="13"
                  fontWeight="700"
                  className="font-mono"
                >
                  {spec.rowLabels?.[rIdx] ?? ""}
                </text>
              </g>
            )}

            {row.map((cell, cIdx) => {
              const hl = spec.highlights.find((h) => h.row === rIdx && h.col === cIdx);
              const fill = hl
                ? (CELL_FILL[hl.color] ?? HIGHLIGHT)
                : rowHighlighted
                  ? "#FEF9C3"
                  : PAPER;
              return (
                <g key={`cell-${rIdx}-${cIdx}`} transform={`translate(${labelW + cIdx * colW}, 0)`}>
                  <motion.rect
                    x={0}
                    y={0}
                    width={colW}
                    height={rowH}
                    animate={{ fill }}
                    initial={false}
                    transition={{ duration }}
                    stroke={INK}
                    strokeWidth={1.4}
                  />
                  <motion.text
                    key={`${rIdx}-${cIdx}-${String(cell)}`}
                    x={colW / 2}
                    y={rowH / 2 + 6}
                    textAnchor="middle"
                    fill={DARK_INK}
                    fontSize="17"
                    fontWeight="700"
                    className="font-hand"
                    initial={reducedMotion ? false : { opacity: 0.3, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration }}
                  >
                    {String(cell)}
                  </motion.text>
                </g>
              );
            })}
          </g>
        );
      })}

      {/* Subtle hand-drawn outer bottom underline */}
      <path
        d={wobbleLinePath(padX + labelW, height - 14, padX + labelW + cols * colW, height - 14, 9)}
        fill="none"
        stroke={INK}
        strokeWidth={1.2}
        strokeOpacity={0.35}
      />
    </svg>
  );
}
