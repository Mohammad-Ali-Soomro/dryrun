import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

// 5. K-Means Clustering (1-2 iterations)
export const kMeansInputSchema = z.object({
  points: z
    .array(z.tuple([z.number(), z.number()]))
    .min(2)
    .max(12),
  centroids: z
    .array(z.tuple([z.number(), z.number()]))
    .min(2)
    .max(4),
  iterations: z.number().int().min(1).max(3).default(2),
});

export const kMeansEngine: TraceEngine<z.infer<typeof kMeansInputSchema>> = {
  name: "kMeans",
  label: "K-Means Clustering",
  batch: "C",
  category: "Machine Learning",
  inputSchema: kMeansInputSchema,
  defaultInput: {
    points: [
      [1, 1],
      [2, 1],
      [4, 3],
      [5, 4],
    ],
    centroids: [
      [1, 1],
      [5, 4],
    ],
    iterations: 2,
  },
  run(rawInput) {
    const input = kMeansInputSchema.parse(rawInput);
    let centroids = input.centroids.map((c) => [c[0], c[1]] as [number, number]);
    let assignments: number[] = Array(input.points.length).fill(0);
    const frames: Frame[] = [];

    for (let iter = 1; iter <= input.iterations; iter++) {
      assignments = input.points.map(([px, py]) => {
        let bestK = 0;
        let bestDist = Infinity;
        centroids.forEach(([cx, cy], k) => {
          const d = Math.hypot(px - cx, py - cy);
          if (d < bestDist) {
            bestDist = d;
            bestK = k;
          }
        });
        return bestK;
      });

      const nextCentroids: [number, number][] = centroids.map((oldC, k) => {
        const members = input.points.filter((_, idx) => assignments[idx] === k);
        if (members.length === 0) return oldC;
        const mx = members.reduce((s, p) => s + p[0], 0) / members.length;
        const my = members.reduce((s, p) => s + p[1], 0) / members.length;
        return [round2(mx), round2(my)];
      });

      frames.push({
        id: `km-iter-${iter}`,
        explanation: `Iteration ${iter}: assign points → [${assignments.map((k) => `C${k}`).join(", ")}]; update centroids to ${nextCentroids.map((c) => `(${c[0]},${c[1]})`).join(", ")}.`,
        pseudocodeLine: 3,
        state: { iteration: iter, assignments: [...assignments], centroids: nextCentroids },
        boardChanges: input.points.flatMap((_, idx) => [
          { action: "setCell", row: idx, col: iter - 1, value: `C${assignments[idx]}` },
          {
            action: "highlightCell",
            row: idx,
            col: iter - 1,
            color: assignments[idx] === 0 ? "highlight" : "green",
          },
        ]),
      });
      centroids = nextCentroids;
    }

    return {
      algorithm: "kMeans",
      title: `K-Means (${input.iterations} iterations)`,
      input,
      initialDiagram: {
        id: "km-table",
        type: "table",
        spec: {
          title: "Cluster Assignments per Iteration",
          headers: Array.from({ length: input.iterations }, (_, i) => `Iter ${i + 1}`),
          rowLabels: input.points.map(([x, y]) => `(${x},${y})`),
          rows: input.points.map(() => Array(input.iterations).fill("-")),
        },
      },
      code: {
        language: "ts",
        code: [
          "for (iter = 1..K_ITERS) {",
          "  assign each point to nearest centroid;",
          "  recompute each centroid as mean of assigned points;",
          "}",
        ].join("\n"),
      },
      frames,
      result: { assignments, centroids },
    };
  },
};

// 6. Perceptron Weight Update
export const perceptronInputSchema = z.object({
  weights: z.array(z.number()).min(1).max(4),
  bias: z.number().default(0),
  learningRate: z.number().positive().default(0.5),
  samples: z
    .array(
      z.object({
        x: z.array(z.number()),
        y: z.union([z.literal(0), z.literal(1)]),
      }),
    )
    .min(1)
    .max(8),
});

export const perceptronEngine: TraceEngine<z.infer<typeof perceptronInputSchema>> = {
  name: "perceptron",
  label: "Perceptron Update Rule",
  batch: "C",
  category: "Machine Learning",
  inputSchema: perceptronInputSchema,
  defaultInput: {
    weights: [0, 0],
    bias: 0,
    learningRate: 1,
    samples: [
      { x: [1, 1], y: 1 },
      { x: [1, 0], y: 0 },
      { x: [0, 1], y: 0 },
    ],
  },
  run(rawInput) {
    const input = perceptronInputSchema.parse(rawInput);
    const w = [...input.weights];
    let b = input.bias;
    const frames: Frame[] = [];

    input.samples.forEach((sample, idx) => {
      const z = sample.x.reduce((s, xi, j) => s + xi * (w[j] ?? 0), b);
      const yHat = z >= 0 ? 1 : 0;
      const err = sample.y - yHat;
      if (err !== 0) {
        for (let j = 0; j < w.length; j++) {
          w[j] = round4(w[j]! + input.learningRate * err * (sample.x[j] ?? 0));
        }
        b = round4(b + input.learningRate * err);
      }

      frames.push({
        id: `perc-${idx}`,
        explanation: `Sample (${sample.x.join(",")}) y=${sample.y}: z=${round2(z)}, ŷ=${yHat}, err=${err} → w=[${w.join(",")}], b=${b}.`,
        pseudocodeLine: 3,
        state: { z: round4(z), yHat, err, weights: [...w], bias: b },
        boardChanges: [
          { action: "setCell", row: idx, col: 0, value: yHat },
          { action: "setCell", row: idx, col: 1, value: err },
          { action: "setCell", row: idx, col: 2, value: `[${w.join(",")}]` },
          { action: "highlightCell", row: idx, col: 2, color: err === 0 ? "green" : "highlight" },
        ],
      });
    });

    return {
      algorithm: "perceptron",
      title: "Perceptron Weight Update",
      input,
      initialDiagram: {
        id: "perc-table",
        type: "table",
        spec: {
          title: `η = ${input.learningRate}`,
          headers: ["ŷ", "err", "Weights"],
          rowLabels: input.samples.map((s) => `(${s.x.join(",")})→${s.y}`),
          rows: input.samples.map(() => ["-", "-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: [
          "const yHat = (dot(w, x) + b >= 0) ? 1 : 0;",
          "const err = y - yHat;",
          "w = w + lr * err * x; b = b + lr * err;",
        ].join("\n"),
      },
      frames,
      result: { weights: w, bias: b },
    };
  },
};

// 7. Gradient Descent on f(x) = a*x^2 + b*x + c
export const gradientDescentInputSchema = z.object({
  a: z.number().default(1),
  b: z.number().default(-4),
  c: z.number().default(5),
  x0: z.number().default(0),
  learningRate: z.number().positive().default(0.25),
  steps: z.number().int().min(1).max(12).default(4),
});

export const gradientDescentEngine: TraceEngine<z.infer<typeof gradientDescentInputSchema>> = {
  name: "gradientDescent",
  label: "Gradient Descent Steps",
  batch: "C",
  category: "Machine Learning",
  inputSchema: gradientDescentInputSchema,
  defaultInput: { a: 1, b: -4, c: 5, x0: 0, learningRate: 0.25, steps: 4 },
  run(rawInput) {
    const input = gradientDescentInputSchema.parse(rawInput);
    let x = input.x0;
    const frames: Frame[] = [];

    for (let s = 0; s < input.steps; s++) {
      const fx = round4(input.a * x * x + input.b * x + input.c);
      const grad = round4(2 * input.a * x + input.b);
      const nextX = round4(x - input.learningRate * grad);

      frames.push({
        id: `gd-${s}`,
        explanation: `Step ${s + 1}: x=${x}, f'(x)=${grad} → x_next = ${x} - ${input.learningRate}*(${grad}) = ${nextX}.`,
        pseudocodeLine: 3,
        state: { step: s + 1, x, fx, grad, nextX },
        boardChanges: [
          { action: "setCell", row: s, col: 0, value: x },
          { action: "setCell", row: s, col: 1, value: fx },
          { action: "setCell", row: s, col: 2, value: grad },
          { action: "setCell", row: s, col: 3, value: nextX },
          { action: "highlightCell", row: s, col: 3, color: "green" },
        ],
      });
      x = nextX;
    }

    const finalFx = round4(input.a * x * x + input.b * x + input.c);
    return {
      algorithm: "gradientDescent",
      title: `Gradient Descent on f(x)=${input.a}x² + ${input.b}x + ${input.c}`,
      input,
      initialDiagram: {
        id: "gd-table",
        type: "table",
        spec: {
          title: `η = ${input.learningRate}, x₀ = ${input.x0}`,
          headers: ["x", "f(x)", "f'(x)", "next x"],
          rowLabels: Array.from({ length: input.steps }, (_, i) => `Step ${i + 1}`),
          rows: Array.from({ length: input.steps }, () => ["-", "-", "-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: ["grad = 2 * a * x + b;", "x = x - lr * grad;"].join("\n"),
      },
      frames,
      result: { x, fx: finalFx },
    };
  },
};

// 8. Linear Regression Closed Form (OLS)
export const linearRegressionInputSchema = z.object({
  points: z
    .array(z.tuple([z.number(), z.number()]))
    .min(2)
    .max(10),
});

export const linearRegressionEngine: TraceEngine<z.infer<typeof linearRegressionInputSchema>> = {
  name: "linearRegression",
  label: "Linear Regression (Closed Form)",
  batch: "C",
  category: "Machine Learning",
  inputSchema: linearRegressionInputSchema,
  defaultInput: {
    points: [
      [1, 2],
      [2, 4],
      [3, 5],
      [4, 4],
      [5, 5],
    ],
  },
  run(rawInput) {
    const input = linearRegressionInputSchema.parse(rawInput);
    const n = input.points.length;
    const meanX = input.points.reduce((s, [x]) => s + x, 0) / n;
    const meanY = input.points.reduce((s, [, y]) => s + y, 0) / n;

    let num = 0;
    let den = 0;
    for (const [x, y] of input.points) {
      num += (x - meanX) * (y - meanY);
      den += (x - meanX) ** 2;
    }
    const slope = den === 0 ? 0 : round4(num / den);
    const intercept = round4(meanY - slope * meanX);
    const mse = round4(
      input.points.reduce((s, [x, y]) => s + (y - (slope * x + intercept)) ** 2, 0) / n,
    );

    const frames: Frame[] = [
      {
        id: "lr-means",
        explanation: `Compute sample means: x̄ = ${round4(meanX)}, ȳ = ${round4(meanY)}.`,
        pseudocodeLine: 1,
        state: { meanX: round4(meanX), meanY: round4(meanY) },
        boardChanges: [
          { action: "setCell", row: 0, col: 0, value: round4(meanX) },
          { action: "setCell", row: 0, col: 1, value: round4(meanY) },
        ],
      },
      {
        id: "lr-slope",
        explanation: `Slope w1 = Σ(x-x̄)(y-ȳ) / Σ(x-x̄)² = ${round4(num)} / ${round4(den)} = ${slope}.`,
        pseudocodeLine: 2,
        state: { num: round4(num), den: round4(den), slope },
        boardChanges: [
          { action: "setCell", row: 1, col: 0, value: slope },
          { action: "highlightCell", row: 1, col: 0, color: "green" },
        ],
      },
      {
        id: "lr-intercept",
        explanation: `Intercept w0 = ȳ - w1·x̄ = ${intercept}; MSE = ${mse}.`,
        pseudocodeLine: 3,
        state: { intercept, mse },
        boardChanges: [
          { action: "setCell", row: 1, col: 1, value: intercept },
          { action: "setCell", row: 2, col: 0, value: mse },
          { action: "highlightRow", row: 1 },
        ],
      },
    ];

    return {
      algorithm: "linearRegression",
      title: `OLS Linear Regression: y = ${slope}x + ${intercept}`,
      input,
      initialDiagram: {
        id: "lr-table",
        type: "table",
        spec: {
          title: "Closed-Form OLS Parameters",
          headers: ["Param A", "Param B"],
          rowLabels: ["Means (x̄,ȳ)", "Fit (w1,w0)", "MSE"],
          rows: [
            ["-", "-"],
            ["-", "-"],
            ["-", "-"],
          ],
        },
      },
      code: {
        language: "ts",
        code: [
          "meanX = avg(x); meanY = avg(y);",
          "w1 = sum((x - meanX) * (y - meanY)) / sum((x - meanX) ** 2);",
          "w0 = meanY - w1 * meanX;",
        ].join("\n"),
      },
      frames,
      result: { slope, intercept, mse, meanX: round4(meanX), meanY: round4(meanY) },
    };
  },
};

// 9. Bayes Theorem & Naive Bayes Classifier
export const naiveBayesInputSchema = z.object({
  classes: z.array(z.string().min(1)).min(2).max(4),
  priors: z.record(z.string(), z.number().positive()),
  likelihoods: z.record(z.string(), z.record(z.string(), z.number().nonnegative())), // class -> feature -> P(x_i|C)
  evidenceFeatures: z.array(z.string().min(1)).min(1),
});

export const naiveBayesEngine: TraceEngine<z.infer<typeof naiveBayesInputSchema>> = {
  name: "naiveBayes",
  label: "Bayes & Naive Bayes Classifier",
  batch: "C",
  category: "Machine Learning",
  inputSchema: naiveBayesInputSchema,
  defaultInput: {
    classes: ["Spam", "Ham"],
    priors: { Spam: 0.4, Ham: 0.6 },
    likelihoods: {
      Spam: { free: 0.7, win: 0.5 },
      Ham: { free: 0.1, win: 0.1 },
    },
    evidenceFeatures: ["free", "win"],
  },
  run(rawInput) {
    const input = naiveBayesInputSchema.parse(rawInput);
    const unnormalized: Record<string, number> = {};
    const frames: Frame[] = [];

    input.classes.forEach((cls, idx) => {
      let score = input.priors[cls] ?? 0;
      for (const feat of input.evidenceFeatures) {
        score *= input.likelihoods[cls]?.[feat] ?? 0;
      }
      unnormalized[cls] = score;
      frames.push({
        id: `nb-unnorm-${cls}`,
        explanation: `Unnormalized P(${cls})∏P(x|${cls}) = ${input.priors[cls]} × ${input.evidenceFeatures.map((f) => input.likelihoods[cls]?.[f]).join(" × ")} = ${round4(score)}.`,
        pseudocodeLine: 2,
        state: { cls, score: round4(score) },
        boardChanges: [{ action: "setCell", row: idx, col: 0, value: round4(score) }],
      });
    });

    const total = Object.values(unnormalized).reduce((s, v) => s + v, 0);
    const posteriors: Record<string, number> = {};
    let bestClass = input.classes[0]!;
    let bestPost = -1;

    input.classes.forEach((cls, idx) => {
      const post = total === 0 ? 0 : round4(unnormalized[cls]! / total);
      posteriors[cls] = post;
      if (post > bestPost) {
        bestPost = post;
        bestClass = cls;
      }
      frames.push({
        id: `nb-post-${cls}`,
        explanation: `Normalize posterior P(${cls}|X) = ${round4(unnormalized[cls]!)} / ${round4(total)} = ${post}.`,
        pseudocodeLine: 4,
        state: { cls, posterior: post },
        boardChanges: [
          { action: "setCell", row: idx, col: 1, value: post },
          {
            action: "highlightCell",
            row: idx,
            col: 1,
            color: cls === bestClass ? "green" : "highlight",
          },
        ],
      });
    });

    return {
      algorithm: "naiveBayes",
      title: `Naive Bayes → Predicted: ${bestClass}`,
      input,
      initialDiagram: {
        id: "nb-table",
        type: "table",
        spec: {
          title: `Features: [${input.evidenceFeatures.join(", ")}]`,
          headers: ["Joint Score", "Posterior P(C|X)"],
          rowLabels: input.classes,
          rows: input.classes.map(() => ["-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: ["joint[C] = P(C) * prod(P(x_i | C));", "P(C | X) = joint[C] / sum(joint);"].join(
          "\n",
        ),
      },
      frames,
      result: { posteriors, predictedClass: bestClass },
    };
  },
};

// 10. Decision Tree Entropy & Information Gain
export const decisionTreeGainInputSchema = z.object({
  rows: z
    .array(
      z.object({
        attributes: z.record(z.string(), z.string()),
        label: z.string().min(1),
      }),
    )
    .min(2),
});

function entropy(labels: string[]): number {
  const n = labels.length;
  if (n === 0) return 0;
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  let h = 0;
  for (const c of counts.values()) {
    const p = c / n;
    h -= p * Math.log2(p);
  }
  return round4(h);
}

export const decisionTreeGainEngine: TraceEngine<z.infer<typeof decisionTreeGainInputSchema>> = {
  name: "decisionTreeGain",
  label: "Decision Tree Entropy & Info Gain",
  batch: "C",
  category: "Machine Learning",
  inputSchema: decisionTreeGainInputSchema,
  defaultInput: {
    rows: [
      { attributes: { Weather: "Sunny", Wind: "Weak" }, label: "No" },
      { attributes: { Weather: "Sunny", Wind: "Strong" }, label: "No" },
      { attributes: { Weather: "Rain", Wind: "Weak" }, label: "Yes" },
      { attributes: { Weather: "Rain", Wind: "Strong" }, label: "Yes" },
    ],
  },
  run(rawInput) {
    const input = decisionTreeGainInputSchema.parse(rawInput);
    const parentEntropy = entropy(input.rows.map((r) => r.label));
    const attrNames = Object.keys(input.rows[0]?.attributes ?? {});
    const gains: Record<string, number> = {};
    let bestAttr = attrNames[0] ?? "";
    let bestGain = -1;
    const frames: Frame[] = [];

    attrNames.forEach((attr, idx) => {
      const groups = new Map<string, string[]>();
      for (const row of input.rows) {
        const val = row.attributes[attr] ?? "";
        const list = groups.get(val) ?? [];
        list.push(row.label);
        groups.set(val, list);
      }
      let weightedEntropy = 0;
      for (const labels of groups.values()) {
        weightedEntropy += (labels.length / input.rows.length) * entropy(labels);
      }
      weightedEntropy = round4(weightedEntropy);
      const gain = round4(parentEntropy - weightedEntropy);
      gains[attr] = gain;
      if (gain > bestGain) {
        bestGain = gain;
        bestAttr = attr;
      }

      frames.push({
        id: `dt-gain-${attr}`,
        explanation: `Attribute ${attr}: H(S)=${parentEntropy}, weighted H=${weightedEntropy}, IG(S, ${attr})=${gain}.`,
        pseudocodeLine: 3,
        state: { attr, parentEntropy, weightedEntropy, gain },
        boardChanges: [
          { action: "setCell", row: idx, col: 0, value: weightedEntropy },
          { action: "setCell", row: idx, col: 1, value: gain },
          {
            action: "highlightCell",
            row: idx,
            col: 1,
            color: gain === bestGain ? "green" : "highlight",
          },
        ],
      });
    });

    return {
      algorithm: "decisionTreeGain",
      title: `Decision Tree Split → Best: ${bestAttr} (IG=${bestGain})`,
      input,
      initialDiagram: {
        id: "dt-table",
        type: "table",
        spec: {
          title: `Parent H(S) = ${parentEntropy}`,
          headers: ["Weighted H", "Info Gain"],
          rowLabels: attrNames,
          rows: attrNames.map(() => ["-", "-"]),
        },
      },
      code: {
        language: "ts",
        code: ["H(S) = -sum(p * log2(p));", "IG(S, A) = H(S) - sum((|Sv| / |S|) * H(Sv));"].join(
          "\n",
        ),
      },
      frames,
      result: { parentEntropy, gains, bestAttribute: bestAttr, bestGain },
    };
  },
};

// 11. Tiny 2-2-1 Neural Net Forward & Backprop Step
export const tinyNeuralNetInputSchema = z.object({
  x: z.tuple([z.number(), z.number()]).default([1, 0]),
  target: z.number().default(1),
  learningRate: z.number().positive().default(0.5),
  wInHid: z.tuple([z.tuple([z.number(), z.number()]), z.tuple([z.number(), z.number()])]).default([
    [0.2, 0.4],
    [-0.3, 0.1],
  ]),
  wHidOut: z.tuple([z.number(), z.number()]).default([0.5, -0.2]),
});

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export const tinyNeuralNetEngine: TraceEngine<z.infer<typeof tinyNeuralNetInputSchema>> = {
  name: "tinyNeuralNet",
  label: "2-2-1 Neural Net Forward & Backprop",
  batch: "C",
  category: "Machine Learning",
  inputSchema: tinyNeuralNetInputSchema,
  defaultInput: {
    x: [1, 0],
    target: 1,
    learningRate: 0.5,
    wInHid: [
      [0.2, 0.4],
      [-0.3, 0.1],
    ],
    wHidOut: [0.5, -0.2],
  },
  run(rawInput) {
    const input = tinyNeuralNetInputSchema.parse(rawInput);
    const [x1, x2] = input.x;
    const [[w11, w12], [w21, w22]] = input.wInHid;
    const [v1, v2] = input.wHidOut;

    const h1 = round4(sigmoid(x1 * w11 + x2 * w21));
    const h2 = round4(sigmoid(x1 * w12 + x2 * w22));
    const yHat = round4(sigmoid(h1 * v1 + h2 * v2));
    const loss = round4(0.5 * (input.target - yHat) ** 2);

    // Backprop deltas (squared error loss 0.5 * (target - yHat)^2)
    const deltaOut = round4((yHat - input.target) * yHat * (1 - yHat));
    const gradV1 = round4(deltaOut * h1);
    const gradV2 = round4(deltaOut * h2);
    const deltaH1 = round4(deltaOut * v1 * h1 * (1 - h1));
    const deltaH2 = round4(deltaOut * v2 * h2 * (1 - h2));

    const newV1 = round4(v1 - input.learningRate * gradV1);
    const newV2 = round4(v2 - input.learningRate * gradV2);

    const frames: Frame[] = [
      {
        id: "nn-forward",
        explanation: `Forward pass: h1=${h1}, h2=${h2} → output ŷ=${yHat} (loss=${loss}).`,
        pseudocodeLine: 2,
        state: { h1, h2, yHat, loss },
        boardChanges: [
          {
            action: "showActivation",
            activations: { x1, x2, h1, h2, y: yHat },
          },
        ],
      },
      {
        id: "nn-backprop",
        explanation: `Backprop: δ_out=${deltaOut}, ∇v1=${gradV1}, δ_h1=${deltaH1}.`,
        pseudocodeLine: 4,
        state: { deltaOut, gradV1, gradV2, deltaH1, deltaH2 },
        boardChanges: [
          {
            action: "showGradient",
            neuronId: "y",
            gradient: deltaOut,
            from: "h1",
            to: "y",
            edgeGradient: gradV1,
          },
        ],
      },
      {
        id: "nn-update",
        explanation: `Update output weights: v1=${v1} → ${newV1}, v2=${v2} → ${newV2}.`,
        pseudocodeLine: 5,
        state: { newV1, newV2 },
        boardChanges: [
          { action: "updateWeight", from: "h1", to: "y", weight: newV1 },
          { action: "updateWeight", from: "h2", to: "y", weight: newV2 },
        ],
      },
    ];

    return {
      algorithm: "tinyNeuralNet",
      title: `2-2-1 Neural Net (ŷ=${yHat}, loss=${loss})`,
      input,
      initialDiagram: {
        id: "nn-net",
        type: "neuralNet",
        spec: {
          layers: [
            {
              id: "in",
              name: "Input",
              neurons: [
                { id: "x1", label: "x1" },
                { id: "x2", label: "x2" },
              ],
            },
            {
              id: "hid",
              name: "Hidden",
              neurons: [
                { id: "h1", label: "h1" },
                { id: "h2", label: "h2" },
              ],
            },
            {
              id: "out",
              name: "Output",
              neurons: [{ id: "y", label: "ŷ" }],
            },
          ],
          weights: [
            { from: "x1", to: "h1", weight: w11 },
            { from: "x1", to: "h2", weight: w12 },
            { from: "x2", to: "h1", weight: w21 },
            { from: "x2", to: "h2", weight: w22 },
            { from: "h1", to: "y", weight: v1 },
            { from: "h2", to: "y", weight: v2 },
          ],
        },
      },
      code: {
        language: "ts",
        code: [
          "h = sigmoid(W_in * x); yHat = sigmoid(v * h);",
          "deltaOut = (yHat - target) * yHat * (1 - yHat);",
          "v = v - lr * deltaOut * h;",
        ].join("\n"),
      },
      frames,
      result: {
        h1,
        h2,
        yHat,
        loss,
        deltaOut,
        updatedWHidOut: [newV1, newV2],
      },
    };
  },
};
