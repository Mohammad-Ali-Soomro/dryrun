import { z } from "zod";
import type { Frame, Trace, TraceEngine } from "../types";

const heuristicSearchInputSchema = z.object({
  nodes: z.array(z.string().min(1)).min(2),
  heuristics: z.record(z.string(), z.number()),
  edges: z.array(
    z.object({
      from: z.string().min(1),
      to: z.string().min(1),
      cost: z.number().nonnegative(),
    }),
  ),
  start: z.string().min(1),
  goal: z.string().min(1),
});

function runInformedSearch(
  algorithm: "aStar" | "greedyBestFirst",
  title: string,
  input: z.infer<typeof heuristicSearchInputSchema>,
): Trace {
  const isAStar = algorithm === "aStar";
  const adj = new Map<string, { to: string; cost: number }[]>();
  for (const n of input.nodes) adj.set(n, []);
  for (const e of input.edges) adj.get(e.from)?.push({ to: e.to, cost: e.cost });

  interface FrontierEntry {
    node: string;
    g: number;
    h: number;
    f: number;
    path: string[];
  }

  const hStart = input.heuristics[input.start] ?? 0;
  const frontier: FrontierEntry[] = [
    { node: input.start, g: 0, h: hStart, f: isAStar ? hStart : hStart, path: [input.start] },
  ];
  const closed = new Set<string>();
  const bestG = new Map<string, number>([[input.start, 0]]);
  const frames: Frame[] = [];
  const expanded: string[] = [];
  let goalPath: string[] | null = null;
  let totalCost: number | null = null;

  while (frontier.length > 0 && frames.length < 25) {
    frontier.sort((a, b) => a.f - b.f || a.node.localeCompare(b.node));
    const curr = frontier.shift()!;
    if (closed.has(curr.node)) continue;
    closed.add(curr.node);
    expanded.push(curr.node);

    if (curr.node === input.goal) {
      goalPath = curr.path;
      totalCost = curr.g;
      frames.push({
        id: `${algorithm}-${frames.length}`,
        explanation: `Pop ${curr.node} (g=${curr.g}, h=${curr.h}, f=${curr.f}): GOAL reached via ${curr.path.join(" → ")}!`,
        pseudocodeLine: 4,
        state: { expanded: [...expanded], current: curr, frontier: [...frontier] },
        boardChanges: [
          { action: "setCell", row: frames.length, col: 0, value: curr.node },
          { action: "setCell", row: frames.length, col: 1, value: curr.g },
          { action: "setCell", row: frames.length, col: 2, value: curr.h },
          { action: "setCell", row: frames.length, col: 3, value: curr.f },
          { action: "setCell", row: frames.length, col: 4, value: "GOAL" },
          { action: "highlightCell", row: frames.length, col: 0, color: "green" },
        ],
      });
      break;
    }

    for (const edge of adj.get(curr.node) ?? []) {
      if (closed.has(edge.to)) continue;
      const gNext = curr.g + edge.cost;
      const hNext = input.heuristics[edge.to] ?? 0;
      const fNext = isAStar ? gNext + hNext : hNext;
      const prevG = bestG.get(edge.to);
      if (prevG === undefined || gNext < prevG) {
        bestG.set(edge.to, gNext);
        frontier.push({
          node: edge.to,
          g: gNext,
          h: hNext,
          f: fNext,
          path: [...curr.path, edge.to],
        });
      }
    }

    frontier.sort((a, b) => a.f - b.f || a.node.localeCompare(b.node));
    const frontierStr = frontier.map((x) => `${x.node}(${x.f})`).join(", ") || "empty";
    const rowIdx = frames.length;
    frames.push({
      id: `${algorithm}-${rowIdx}`,
      explanation: `Expand ${curr.node} (g=${curr.g}, h=${curr.h}, f=${curr.f}). Frontier: [${frontierStr}].`,
      pseudocodeLine: 5,
      state: { expanded: [...expanded], current: curr, frontier: frontier.map((f) => ({ ...f })) },
      boardChanges: [
        { action: "setCell", row: rowIdx, col: 0, value: curr.node },
        { action: "setCell", row: rowIdx, col: 1, value: curr.g },
        { action: "setCell", row: rowIdx, col: 2, value: curr.h },
        { action: "setCell", row: rowIdx, col: 3, value: curr.f },
        { action: "setCell", row: rowIdx, col: 4, value: frontierStr },
        { action: "highlightRow", row: rowIdx },
      ],
    });
  }

  return {
    algorithm,
    title,
    input,
    initialDiagram: {
      id: `${algorithm}-table`,
      type: "table",
      spec: {
        title: `${title} Frontier Table`,
        headers: ["Expand", "g", "h", "f", "Frontier"],
        rowLabels: frames.map((_, i) => `Step ${i + 1}`),
        rows: frames.map(() => ["-", "-", "-", "-", "-"]),
      },
    },
    code: {
      language: "ts",
      code: isAStar
        ? "f(n) = g(n) + h(n); pop min f from frontier until goal;"
        : "f(n) = h(n); pop min h from frontier until goal;",
    },
    frames,
    result: { path: goalPath, totalCost, expanded },
  };
}

// 1. A* Search
export const aStarEngine: TraceEngine<z.infer<typeof heuristicSearchInputSchema>> = {
  name: "aStar",
  label: "A* Search",
  batch: "C",
  category: "AI Search",
  inputSchema: heuristicSearchInputSchema,
  defaultInput: {
    nodes: ["S", "A", "B", "C", "G"],
    heuristics: { S: 5, A: 3, B: 4, C: 2, G: 0 },
    edges: [
      { from: "S", to: "A", cost: 1 },
      { from: "S", to: "B", cost: 4 },
      { from: "A", to: "C", cost: 2 },
      { from: "B", to: "G", cost: 3 },
      { from: "C", to: "G", cost: 2 },
    ],
    start: "S",
    goal: "G",
  },
  run: (input) => runInformedSearch("aStar", "A* Search", heuristicSearchInputSchema.parse(input)),
};

// 2. Greedy Best-First Search
export const greedyBestFirstEngine: TraceEngine<z.infer<typeof heuristicSearchInputSchema>> = {
  name: "greedyBestFirst",
  label: "Greedy Best-First Search",
  batch: "C",
  category: "AI Search",
  inputSchema: heuristicSearchInputSchema,
  defaultInput: {
    nodes: ["S", "A", "B", "C", "G"],
    heuristics: { S: 5, A: 4, B: 2, C: 3, G: 0 },
    edges: [
      { from: "S", to: "A", cost: 1 },
      { from: "S", to: "B", cost: 4 },
      { from: "A", to: "C", cost: 2 },
      { from: "B", to: "G", cost: 3 },
      { from: "C", to: "G", cost: 1 },
    ],
    start: "S",
    goal: "G",
  },
  run: (input) =>
    runInformedSearch(
      "greedyBestFirst",
      "Greedy Best-First Search",
      heuristicSearchInputSchema.parse(input),
    ),
};

// 3. Minimax with Alpha-Beta Pruning
export const minimaxAlphaBetaInputSchema = z.object({
  rootId: z.string().min(1),
  nodes: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      parentId: z.string().nullable(),
      role: z.enum(["max", "min"]).optional(),
      value: z.number().optional(),
    }),
  ),
});

export const minimaxAlphaBetaEngine: TraceEngine<z.infer<typeof minimaxAlphaBetaInputSchema>> = {
  name: "minimaxAlphaBeta",
  label: "Minimax with Alpha-Beta Pruning",
  batch: "C",
  category: "AI Search",
  inputSchema: minimaxAlphaBetaInputSchema,
  defaultInput: {
    rootId: "R",
    nodes: [
      { id: "R", label: "MAX", parentId: null, role: "max" },
      { id: "L", label: "MIN", parentId: "R", role: "min" },
      { id: "M", label: "MIN", parentId: "R", role: "min" },
      { id: "L1", label: "3", parentId: "L", value: 3 },
      { id: "L2", label: "5", parentId: "L", value: 5 },
      { id: "M1", label: "2", parentId: "M", value: 2 },
      { id: "M2", label: "9", parentId: "M", value: 9 },
    ],
  },
  run(rawInput) {
    const input = minimaxAlphaBetaInputSchema.parse(rawInput);
    const byId = new Map(input.nodes.map((n) => [n.id, n]));
    const childrenMap = new Map<string, string[]>();
    for (const n of input.nodes) childrenMap.set(n.id, []);
    for (const n of input.nodes) {
      if (n.parentId) childrenMap.get(n.parentId)?.push(n.id);
    }

    const frames: Frame[] = [];
    const prunedIds: string[] = [];

    function alphabeta(
      nodeId: string,
      alpha: number,
      beta: number,
      isMax: boolean,
    ): { value: number; bestLeafId: string } {
      const node = byId.get(nodeId)!;
      const children = childrenMap.get(nodeId) ?? [];
      if (children.length === 0) {
        return { value: node.value ?? 0, bestLeafId: nodeId };
      }

      let bestVal = isMax ? -Infinity : Infinity;
      let bestLeafId = children[0]!;
      let a = alpha;
      let b = beta;

      for (let idx = 0; idx < children.length; idx++) {
        const childId = children[idx]!;
        const childRes = alphabeta(childId, a, b, !isMax);
        if (isMax) {
          if (childRes.value > bestVal) {
            bestVal = childRes.value;
            bestLeafId = childRes.bestLeafId;
          }
          a = Math.max(a, bestVal);
        } else {
          if (childRes.value < bestVal) {
            bestVal = childRes.value;
            bestLeafId = childRes.bestLeafId;
          }
          b = Math.min(b, bestVal);
        }

        frames.push({
          id: `ab-eval-${nodeId}-${childId}`,
          explanation: `${node.label} (${nodeId}) evaluates child ${childId}=${childRes.value} → val=${bestVal}, α=${a === -Infinity ? "-∞" : a}, β=${b === Infinity ? "+∞" : b}.`,
          pseudocodeLine: isMax ? 4 : 7,
          state: { nodeId, bestVal, alpha: a, beta: b },
          boardChanges: [
            {
              action: "setValue",
              nodeId,
              value: bestVal,
              alpha: a === -Infinity ? "-∞" : a,
              beta: b === Infinity ? "+∞" : b,
            },
          ],
        });

        if (b <= a && idx + 1 < children.length) {
          const remaining = children.slice(idx + 1);
          prunedIds.push(...remaining);
          frames.push({
            id: `ab-prune-${nodeId}-${remaining.join("-")}`,
            explanation: `Beta (${b}) <= Alpha (${a}) at ${nodeId}: prune remaining branch(es) [${remaining.join(", ")}].`,
            pseudocodeLine: 9,
            state: { pruned: [...prunedIds], alpha: a, beta: b },
            boardChanges: remaining.map((id) => ({ action: "prune", nodeId: id })),
          });
          break;
        }
      }

      return { value: bestVal, bestLeafId };
    }

    const res = alphabeta(input.rootId, -Infinity, Infinity, true);
    frames.push({
      id: "ab-best",
      explanation: `Optimal root value = ${res.value} via leaf ${res.bestLeafId}.`,
      pseudocodeLine: 10,
      state: { rootValue: res.value, bestLeafId: res.bestLeafId, prunedIds },
      boardChanges: [{ action: "selectBest", nodeId: res.bestLeafId }],
    });

    return {
      algorithm: "minimaxAlphaBeta",
      title: `Minimax Alpha-Beta (root=${res.value})`,
      input,
      initialDiagram: {
        id: "ab-tree",
        type: "searchTree",
        spec: {
          variant: "game",
          rootId: input.rootId,
          nodes: input.nodes.map((n) => ({
            id: n.id,
            label: n.label,
            parentId: n.parentId,
            role: n.role,
            value: n.value,
          })),
        },
      },
      code: {
        language: "ts",
        code: [
          "function alphabeta(node, alpha, beta, isMax) {",
          "  if (isLeaf(node)) return node.value;",
          "  for (const child of node.children) {",
          "    if (isMax) { v = max(v, alphabeta(child, alpha, beta, false)); alpha = max(alpha, v); }",
          "    else { v = min(v, alphabeta(child, alpha, beta, true)); beta = min(beta, v); }",
          "    if (beta <= alpha) break; // prune",
          "  }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { value: res.value, bestLeafId: res.bestLeafId, prunedIds },
    };
  },
};

// 4. Hill Climbing (1D discrete landscape)
export const hillClimbingInputSchema = z.object({
  values: z.array(z.number()).min(2).max(16),
  startIndex: z.number().int().nonnegative().default(0),
});

export const hillClimbingEngine: TraceEngine<z.infer<typeof hillClimbingInputSchema>> = {
  name: "hillClimbing",
  label: "Hill Climbing Search",
  batch: "C",
  category: "AI Search",
  inputSchema: hillClimbingInputSchema,
  defaultInput: { values: [2, 5, 9, 12, 8, 6, 15, 11], startIndex: 0 },
  run(rawInput) {
    const input = hillClimbingInputSchema.parse(rawInput);
    const n = input.values.length;
    let curr = Math.min(input.startIndex, n - 1);
    const path: number[] = [curr];
    const frames: Frame[] = [
      {
        id: "hc-init",
        explanation: `Start Hill Climbing at index ${curr} (value = ${input.values[curr]}).`,
        pseudocodeLine: 1,
        state: { index: curr, value: input.values[curr] },
        boardChanges: [
          { action: "setPointer", name: "curr", index: curr, color: "ink" },
          { action: "highlight", index: curr, color: "highlight" },
        ],
      },
    ];

    while (true) {
      let bestNeighbor = curr;
      if (curr - 1 >= 0 && input.values[curr - 1]! > input.values[bestNeighbor]!) {
        bestNeighbor = curr - 1;
      }
      if (curr + 1 < n && input.values[curr + 1]! > input.values[bestNeighbor]!) {
        bestNeighbor = curr + 1;
      }

      if (bestNeighbor === curr) {
        frames.push({
          id: `hc-peak-${curr}`,
          explanation: `No neighbor exceeds ${input.values[curr]} at index ${curr}; stop at local maximum.`,
          pseudocodeLine: 4,
          state: { peakIndex: curr, peakValue: input.values[curr], path },
          boardChanges: [
            { action: "setPointer", name: "peak", index: curr, color: "green" },
            { action: "highlight", index: curr, color: "green" },
          ],
        });
        break;
      }

      curr = bestNeighbor;
      path.push(curr);
      frames.push({
        id: `hc-move-${curr}`,
        explanation: `Move uphill to index ${curr} (value = ${input.values[curr]}).`,
        pseudocodeLine: 3,
        state: { index: curr, value: input.values[curr], path: [...path] },
        boardChanges: [
          { action: "setPointer", name: "curr", index: curr, color: "ink" },
          { action: "highlight", index: curr, color: "highlight" },
        ],
      });
    }

    return {
      algorithm: "hillClimbing",
      title: `Hill Climbing from index ${input.startIndex}`,
      input,
      initialDiagram: {
        id: "hc-arr",
        type: "array",
        spec: { values: input.values, showIndices: true },
      },
      code: {
        language: "ts",
        code: [
          "let curr = startIndex;",
          "while (true) {",
          "  const next = highestNeighbor(curr);",
          "  if (val[next] <= val[curr]) return curr;",
          "  curr = next;",
          "}",
        ].join("\n"),
      },
      frames,
      result: { peakIndex: curr, peakValue: input.values[curr]!, path },
    };
  },
};
