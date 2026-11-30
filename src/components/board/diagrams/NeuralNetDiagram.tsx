"use client";

import { motion } from "framer-motion";
import { neuralNetSpecSchema } from "@/lib/board/diagrams/neural-net";
import { CORRECT, DARK_INK, HIGHLIGHT, INK, PAPER, WRONG } from "./svg-sketch";

export function NeuralNetDiagram({
  rawSpec,
  reducedMotion,
}: {
  rawSpec: Record<string, unknown>;
  reducedMotion: boolean;
}) {
  const spec = neuralNetSpecSchema.parse(rawSpec);
  const layerCount = Math.max(1, spec.layers.length);
  const maxNeurons = Math.max(1, ...spec.layers.map((l) => l.neurons.length));
  const width = Math.max(440, layerCount * 168 + 64);
  const height = Math.max(200, maxNeurons * 72 + 56);
  const duration = reducedMotion ? 0 : 0.35;

  const pos: Record<string, { x: number; y: number }> = {};
  spec.layers.forEach((layer, lIdx) => {
    const x = 80 + lIdx * 168;
    const count = layer.neurons.length;
    const totalH = (count - 1) * 72;
    const startY = height / 2 - totalH / 2 + 8;
    layer.neurons.forEach((neuron, nIdx) => {
      pos[neuron.id] = { x, y: startY + nIdx * 72 };
    });
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Neural network diagram"
      className="h-auto w-full max-w-full"
    >
      <text x={16} y={22} fill={INK} fontSize="13" fontWeight="700" className="font-mono">
        {spec.mode === "backward"
          ? "BACKPROP (gradients ←)"
          : spec.mode === "forward"
            ? "FORWARD PASS (activations →)"
            : "NEURAL NET"}
      </text>

      {/* Weights */}
      {spec.weights.map((w, idx) => {
        const p1 = pos[w.from];
        const p2 = pos[w.to];
        if (!p1 || !p2) return null;
        const isBack = spec.mode === "backward" && w.gradient !== undefined;
        const stroke = isBack ? WRONG : w.highlighted ? CORRECT : INK;
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;

        return (
          <g key={`w-${w.from}-${w.to}-${idx}`}>
            <motion.line
              x1={p1.x + 22}
              y1={p1.y}
              x2={p2.x - 22}
              y2={p2.y}
              stroke={stroke}
              strokeWidth={w.highlighted || isBack ? 2.6 : 1.6}
              strokeDasharray={isBack ? "5 3" : undefined}
              transition={{ duration }}
            />
            <rect x={mx - 22} y={my - 10} width={44} height={16} rx={5} fill={PAPER} />
            <text
              x={mx}
              y={my + 2}
              textAnchor="middle"
              fill={isBack ? WRONG : INK}
              fontSize="11"
              fontWeight="700"
              className="font-mono"
            >
              {isBack && w.gradient !== undefined ? `∇=${w.gradient}` : w.weight.toFixed(2)}
            </text>
          </g>
        );
      })}

      {/* Neurons */}
      {spec.layers.map((layer, lIdx) => (
        <g key={layer.id}>
          {layer.name && (
            <text
              x={80 + lIdx * 168}
              y={height - 10}
              textAnchor="middle"
              fill="#475569"
              fontSize="13"
              className="font-hand"
            >
              {layer.name}
            </text>
          )}
          {layer.neurons.map((neuron) => {
            const p = pos[neuron.id];
            if (!p) return null;
            const hasAct = neuron.activation !== undefined;
            const hasGrad = spec.mode === "backward" && neuron.gradient !== undefined;
            return (
              <g key={neuron.id} transform={`translate(${p.x}, ${p.y})`}>
                <motion.circle
                  cx={0}
                  cy={0}
                  r={22}
                  animate={{
                    fill: hasGrad ? "#FEE2E2" : hasAct ? HIGHLIGHT : PAPER,
                  }}
                  transition={{ duration }}
                  stroke={hasGrad ? WRONG : INK}
                  strokeWidth={2}
                />
                <text
                  x={0}
                  y={hasAct ? -2 : 5}
                  textAnchor="middle"
                  fill={DARK_INK}
                  fontSize="14"
                  fontWeight="700"
                  className="font-hand"
                >
                  {neuron.label ?? neuron.id}
                </text>
                {hasAct && (
                  <text
                    x={0}
                    y={12}
                    textAnchor="middle"
                    fill={INK}
                    fontSize="10"
                    fontWeight="700"
                    className="font-mono"
                  >
                    {neuron.activation?.toFixed(2)}
                  </text>
                )}
                {hasGrad && (
                  <text
                    x={0}
                    y={-28}
                    textAnchor="middle"
                    fill={WRONG}
                    fontSize="10"
                    fontWeight="700"
                    className="font-mono"
                  >
                    δ={neuron.gradient?.toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}
