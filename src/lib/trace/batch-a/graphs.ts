import { z } from "zod";
import type { Frame, TraceEngine } from "../types";

const edgeInputSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  weight: z.number().default(1),
});

const graphInputSchema = z.object({
  nodes: z.array(z.string().min(1)).min(1).max(12),
  edges: z.array(edgeInputSchema),
  start: z.string().min(1).optional(),
  directed: z.boolean().default(true),
});

function buildAdj(
  nodes: string[],
  edges: { from: string; to: string; weight: number }[],
  directed: boolean,
) {
  const adj = new Map<string, { to: string; weight: number }[]>();
  for (const n of nodes) adj.set(n, []);
  for (const e of edges) {
    adj.get(e.from)?.push({ to: e.to, weight: e.weight });
    if (!directed) {
      adj.get(e.to)?.push({ to: e.from, weight: e.weight });
    }
  }
  return adj;
}

// 9. BFS
export const bfsEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "bfs",
  label: "Breadth-First Search (BFS)",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      { from: "A", to: "B", weight: 1 },
      { from: "A", to: "C", weight: 1 },
      { from: "B", to: "D", weight: 1 },
      { from: "C", to: "E", weight: 1 },
    ],
    start: "A",
    directed: false,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const start = input.start ?? input.nodes[0]!;
    const adj = buildAdj(input.nodes, input.edges, input.directed);
    const visited = new Set<string>([start]);
    const queue: string[] = [start];
    const order: string[] = [];
    const dist: Record<string, number> = { [start]: 0 };
    const frames: Frame[] = [
      {
        id: "bfs-init",
        explanation: `Enqueue start node ${start} at level 0.`,
        pseudocodeLine: 2,
        state: { queue: [...queue], visited: [...visited], dist: { ...dist } },
        boardChanges: [
          { action: "enqueue", nodeId: start },
          { action: "setLabel", nodeId: start, distance: 0 },
        ],
      },
    ];

    while (queue.length > 0) {
      const u = queue.shift()!;
      order.push(u);
      const changes: Frame["boardChanges"] = [{ action: "visit", nodeId: u }];

      for (const { to: v } of adj.get(u) ?? []) {
        if (!visited.has(v)) {
          visited.add(v);
          dist[v] = (dist[u] ?? 0) + 1;
          queue.push(v);
          changes.push(
            { action: "enqueue", nodeId: v },
            { action: "markEdge", from: u, to: v, status: "tree" },
            { action: "setLabel", nodeId: v, distance: dist[v] },
          );
        }
      }

      frames.push({
        id: `bfs-visit-${u}`,
        explanation: `Dequeue and visit ${u}; queue is now [${queue.join(", ") || "empty"}].`,
        pseudocodeLine: 4,
        state: { current: u, queue: [...queue], order: [...order], dist: { ...dist } },
        boardChanges: changes,
      });
    }

    return {
      algorithm: "bfs",
      title: `BFS from ${start}`,
      input,
      initialDiagram: {
        id: "bfs-graph",
        type: "graph",
        spec: {
          directed: input.directed,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id, distance: id === start ? 0 : "∞" })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to })),
        },
      },
      code: {
        language: "ts",
        code: [
          "visited.add(start); queue.push(start);",
          "while (queue.length > 0) {",
          "  const u = queue.shift();",
          "  for (const v of adj[u]) if (!visited.has(v)) { visited.add(v); queue.push(v); }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { order, distances: dist },
    };
  },
};

// 10. DFS
export const dfsEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "dfs",
  label: "Depth-First Search (DFS)",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      { from: "A", to: "B", weight: 1 },
      { from: "A", to: "C", weight: 1 },
      { from: "B", to: "D", weight: 1 },
      { from: "D", to: "E", weight: 1 },
    ],
    start: "A",
    directed: true,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const start = input.start ?? input.nodes[0]!;
    const adj = buildAdj(input.nodes, input.edges, input.directed);
    const visited = new Set<string>();
    const order: string[] = [];
    const frames: Frame[] = [];

    function dfs(u: string, parent: string | null) {
      visited.add(u);
      order.push(u);
      const changes: Frame["boardChanges"] = [
        { action: "visit", nodeId: u },
        { action: "setLabel", nodeId: u, distance: order.length },
      ];
      if (parent) {
        changes.push({ action: "markEdge", from: parent, to: u, status: "tree" });
      }
      frames.push({
        id: `dfs-visit-${u}`,
        explanation: `Visit node ${u} (discovery #${order.length})${parent ? ` via ${parent} -> ${u}` : ""}.`,
        pseudocodeLine: 2,
        state: { current: u, order: [...order] },
        boardChanges: changes,
      });

      for (const { to: v } of adj.get(u) ?? []) {
        if (!visited.has(v)) {
          dfs(v, u);
        } else if (v !== parent) {
          frames.push({
            id: `dfs-skip-${u}-${v}`,
            explanation: `Edge ${u} -> ${v} leads to already visited node ${v}; skip.`,
            pseudocodeLine: 4,
            state: { current: u, skipped: v, order: [...order] },
            boardChanges: [{ action: "markEdge", from: u, to: v, status: "rejected" }],
          });
        }
      }
    }

    dfs(start, null);

    return {
      algorithm: "dfs",
      title: `DFS from ${start}`,
      input,
      initialDiagram: {
        id: "dfs-graph",
        type: "graph",
        spec: {
          directed: input.directed,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to })),
        },
      },
      code: {
        language: "ts",
        code: [
          "function dfs(u) {",
          "  visited.add(u); order.push(u);",
          "  for (const v of adj[u]) {",
          "    if (!visited.has(v)) dfs(v);",
          "  }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { order },
    };
  },
};

// 11. Dijkstra Shortest Path
export const dijkstraEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "dijkstra",
  label: "Dijkstra Shortest Path",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["A", "B", "C", "D"],
    edges: [
      { from: "A", to: "B", weight: 2 },
      { from: "A", to: "C", weight: 5 },
      { from: "B", to: "C", weight: 1 },
      { from: "B", to: "D", weight: 4 },
      { from: "C", to: "D", weight: 2 },
    ],
    start: "A",
    directed: true,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const start = input.start ?? input.nodes[0]!;
    const adj = buildAdj(input.nodes, input.edges, input.directed);
    const dist: Record<string, number> = {};
    const parent: Record<string, string | null> = {};
    for (const n of input.nodes) {
      dist[n] = n === start ? 0 : Infinity;
      parent[n] = null;
    }
    const settled = new Set<string>();
    const frames: Frame[] = [];

    while (settled.size < input.nodes.length) {
      let u: string | null = null;
      let best = Infinity;
      for (const n of input.nodes) {
        if (!settled.has(n) && dist[n]! < best) {
          best = dist[n]!;
          u = n;
        }
      }
      if (!u) break;

      settled.add(u);
      const changes: Frame["boardChanges"] = [{ action: "visit", nodeId: u }];
      if (parent[u]) {
        changes.push({ action: "markEdge", from: parent[u]!, to: u, status: "tree" });
      }

      const relaxedNotes: string[] = [];
      for (const { to: v, weight } of adj.get(u) ?? []) {
        if (settled.has(v)) continue;
        const candidate = dist[u]! + weight;
        if (candidate < dist[v]!) {
          const oldLabel = dist[v] === Infinity ? "∞" : dist[v]!;
          dist[v] = candidate;
          parent[v] = u;
          relaxedNotes.push(`dist[${v}]: ${oldLabel} -> ${candidate}`);
          changes.push({
            action: "relaxEdge",
            from: u,
            to: v,
            oldDist: oldLabel,
            newDist: candidate,
          });
        }
      }

      frames.push({
        id: `dijk-settle-${u}`,
        explanation: `Settle vertex ${u} (dist=${dist[u]}). ${
          relaxedNotes.length > 0 ? `Relaxed ${relaxedNotes.join(", ")}.` : "No improvements."
        }`,
        pseudocodeLine: 4,
        state: { settled: u, distances: { ...dist }, parent: { ...parent } },
        boardChanges: changes,
      });
    }

    return {
      algorithm: "dijkstra",
      title: `Dijkstra from ${start}`,
      input,
      initialDiagram: {
        id: "dijk-graph",
        type: "graph",
        spec: {
          directed: input.directed,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id, distance: id === start ? 0 : "∞" })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to, weight: e.weight })),
        },
      },
      code: {
        language: "ts",
        code: [
          "dist[start] = 0;",
          "while (unsettled.size > 0) {",
          "  const u = extractMin(dist, unsettled);",
          "  for (const [v, w] of adj[u]) {",
          "    if (dist[u] + w < dist[v]) dist[v] = dist[u] + w;",
          "  }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { distances: dist, parent },
    };
  },
};

// 12. Prim's MST
export const primEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "prim",
  label: "Prim's MST",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["A", "B", "C", "D"],
    edges: [
      { from: "A", to: "B", weight: 1 },
      { from: "A", to: "C", weight: 4 },
      { from: "B", to: "C", weight: 2 },
      { from: "B", to: "D", weight: 5 },
      { from: "C", to: "D", weight: 3 },
    ],
    start: "A",
    directed: false,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const start = input.start ?? input.nodes[0]!;
    const inMst = new Set<string>([start]);
    const mstEdges: { from: string; to: string; weight: number }[] = [];
    let totalWeight = 0;

    const frames: Frame[] = [
      {
        id: "prim-init",
        explanation: `Start Prim's MST at vertex ${start}.`,
        pseudocodeLine: 1,
        state: { inMst: [start], totalWeight: 0 },
        boardChanges: [{ action: "visit", nodeId: start }],
      },
    ];

    while (inMst.size < input.nodes.length) {
      let bestEdge: { from: string; to: string; weight: number } | null = null;
      for (const e of input.edges) {
        const uIn = inMst.has(e.from);
        const vIn = inMst.has(e.to);
        if (uIn !== vIn) {
          const cand = uIn
            ? { from: e.from, to: e.to, weight: e.weight }
            : { from: e.to, to: e.from, weight: e.weight };
          if (!bestEdge || cand.weight < bestEdge.weight) {
            bestEdge = cand;
          }
        }
      }
      if (!bestEdge) break;

      inMst.add(bestEdge.to);
      mstEdges.push(bestEdge);
      totalWeight += bestEdge.weight;
      frames.push({
        id: `prim-add-${bestEdge.from}-${bestEdge.to}`,
        explanation: `Pick minimum crossing edge ${bestEdge.from}–${bestEdge.to} (weight ${bestEdge.weight}); MST weight = ${totalWeight}.`,
        pseudocodeLine: 4,
        state: { inMst: [...inMst], mstEdges: [...mstEdges], totalWeight },
        boardChanges: [
          { action: "visit", nodeId: bestEdge.to },
          { action: "markEdge", from: bestEdge.from, to: bestEdge.to, status: "tree" },
        ],
      });
    }

    return {
      algorithm: "prim",
      title: `Prim's MST from ${start}`,
      input,
      initialDiagram: {
        id: "prim-graph",
        type: "graph",
        spec: {
          directed: false,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to, weight: e.weight })),
        },
      },
      code: {
        language: "ts",
        code: [
          "inMst.add(start);",
          "while (inMst.size < V) {",
          "  const e = minCrossingEdge(inMst);",
          "  inMst.add(e.to); mst.push(e);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { edges: mstEdges, totalWeight },
    };
  },
};

// 13. Kruskal's MST with Union-Find
export const kruskalEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "kruskal",
  label: "Kruskal's MST (Union-Find)",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["A", "B", "C", "D"],
    edges: [
      { from: "A", to: "B", weight: 1 },
      { from: "B", to: "C", weight: 2 },
      { from: "A", to: "C", weight: 3 },
      { from: "C", to: "D", weight: 4 },
      { from: "B", to: "D", weight: 5 },
    ],
    directed: false,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const parent = new Map<string, string>();
    const rank = new Map<string, number>();
    for (const n of input.nodes) {
      parent.set(n, n);
      rank.set(n, 0);
    }

    function find(x: string): string {
      const p = parent.get(x)!;
      if (p !== x) {
        const root = find(p);
        parent.set(x, root);
        return root;
      }
      return p;
    }

    function union(a: string, b: string): boolean {
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) return false;
      const rka = rank.get(ra)!;
      const rkb = rank.get(rb)!;
      if (rka < rkb) parent.set(ra, rb);
      else if (rka > rkb) parent.set(rb, ra);
      else {
        parent.set(rb, ra);
        rank.set(ra, rka + 1);
      }
      return true;
    }

    const sorted = [...input.edges].sort((a, b) => a.weight - b.weight);
    const mst: { from: string; to: string; weight: number }[] = [];
    let totalWeight = 0;
    const frames: Frame[] = [];

    for (const e of sorted) {
      const merged = union(e.from, e.to);
      if (merged) {
        mst.push(e);
        totalWeight += e.weight;
        frames.push({
          id: `krus-add-${e.from}-${e.to}`,
          explanation: `Edge ${e.from}–${e.to} (w=${e.weight}) joins distinct components; add to MST (total=${totalWeight}).`,
          pseudocodeLine: 4,
          state: { edge: e, accepted: true, totalWeight, mst: [...mst] },
          boardChanges: [
            { action: "markEdge", from: e.from, to: e.to, status: "tree" },
            { action: "visit", nodeId: e.from },
            { action: "visit", nodeId: e.to },
          ],
        });
      } else {
        frames.push({
          id: `krus-rej-${e.from}-${e.to}`,
          explanation: `Edge ${e.from}–${e.to} (w=${e.weight}) forms a cycle (find(${e.from}) === find(${e.to})); reject.`,
          pseudocodeLine: 5,
          state: { edge: e, accepted: false, totalWeight },
          boardChanges: [{ action: "markEdge", from: e.from, to: e.to, status: "rejected" }],
        });
      }
    }

    return {
      algorithm: "kruskal",
      title: "Kruskal's MST with Union-Find",
      input,
      initialDiagram: {
        id: "krus-graph",
        type: "graph",
        spec: {
          directed: false,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to, weight: e.weight })),
        },
      },
      code: {
        language: "ts",
        code: [
          "edges.sort((a, b) => a.weight - b.weight);",
          "for (const e of edges) {",
          "  if (find(e.from) !== find(e.to)) {",
          "    union(e.from, e.to); mst.push(e);",
          "  }",
          "}",
        ].join("\n"),
      },
      frames,
      result: { edges: mst, totalWeight },
    };
  },
};

// 14. Bellman-Ford
export const bellmanFordEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "bellmanFord",
  label: "Bellman-Ford Shortest Path",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["S", "A", "B", "C"],
    edges: [
      { from: "S", to: "A", weight: 4 },
      { from: "S", to: "B", weight: 5 },
      { from: "B", to: "A", weight: -2 },
      { from: "A", to: "C", weight: 3 },
      { from: "B", to: "C", weight: 4 },
    ],
    start: "S",
    directed: true,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const start = input.start ?? input.nodes[0]!;
    const dist: Record<string, number> = {};
    for (const n of input.nodes) dist[n] = n === start ? 0 : Infinity;
    const frames: Frame[] = [];

    for (let pass = 1; pass <= input.nodes.length - 1; pass++) {
      let changed = false;
      const changes: Frame["boardChanges"] = [];
      const notes: string[] = [];

      for (const e of input.edges) {
        if (dist[e.from]! !== Infinity && dist[e.from]! + e.weight < dist[e.to]!) {
          const oldLabel = dist[e.to] === Infinity ? "∞" : dist[e.to]!;
          dist[e.to] = dist[e.from]! + e.weight;
          changed = true;
          notes.push(`${e.from}->${e.to} (${oldLabel} -> ${dist[e.to]})`);
          changes.push({
            action: "relaxEdge",
            from: e.from,
            to: e.to,
            oldDist: oldLabel,
            newDist: dist[e.to]!,
          });
        }
      }

      frames.push({
        id: `bf-pass-${pass}`,
        explanation: `Pass ${pass}: ${
          notes.length > 0 ? `relaxed ${notes.join(", ")}.` : "no distances updated (early exit)."
        }`,
        pseudocodeLine: 4,
        state: { pass, distances: { ...dist }, changed },
        boardChanges: changes,
      });
      if (!changed) break;
    }

    let hasNegativeCycle = false;
    for (const e of input.edges) {
      if (dist[e.from]! !== Infinity && dist[e.from]! + e.weight < dist[e.to]!) {
        hasNegativeCycle = true;
        frames.push({
          id: `bf-neg-${e.from}-${e.to}`,
          explanation: `Negative cycle detected on edge ${e.from}->${e.to}!`,
          pseudocodeLine: 7,
          state: { hasNegativeCycle: true },
          boardChanges: [{ action: "markEdge", from: e.from, to: e.to, status: "rejected" }],
        });
        break;
      }
    }

    return {
      algorithm: "bellmanFord",
      title: `Bellman-Ford from ${start}`,
      input,
      initialDiagram: {
        id: "bf-graph",
        type: "graph",
        spec: {
          directed: true,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id, distance: id === start ? 0 : "∞" })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to, weight: e.weight })),
        },
      },
      code: {
        language: "ts",
        code: [
          "dist[start] = 0;",
          "for (let i = 1; i < V; i++) {",
          "  for (const [u, v, w] of edges) {",
          "    if (dist[u] + w < dist[v]) dist[v] = dist[u] + w;",
          "  }",
          "}",
          "// Check V-th pass for negative-weight cycles",
        ].join("\n"),
      },
      frames,
      result: { distances: dist, hasNegativeCycle },
    };
  },
};

// 15. Topological Sort (Kahn's Algorithm)
export const topologicalSortEngine: TraceEngine<z.infer<typeof graphInputSchema>> = {
  name: "topologicalSort",
  label: "Topological Sort (Kahn)",
  batch: "A",
  category: "Graphs",
  inputSchema: graphInputSchema,
  defaultInput: {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [
      { from: "A", to: "C", weight: 1 },
      { from: "B", to: "C", weight: 1 },
      { from: "C", to: "D", weight: 1 },
      { from: "D", to: "E", weight: 1 },
    ],
    directed: true,
  },
  run(rawInput) {
    const input = graphInputSchema.parse(rawInput);
    const inDegree: Record<string, number> = {};
    const adj = new Map<string, string[]>();
    for (const n of input.nodes) {
      inDegree[n] = 0;
      adj.set(n, []);
    }
    for (const e of input.edges) {
      adj.get(e.from)?.push(e.to);
      inDegree[e.to] = (inDegree[e.to] ?? 0) + 1;
    }

    const queue = input.nodes.filter((n) => inDegree[n] === 0);
    const order: string[] = [];
    const frames: Frame[] = [
      {
        id: "topo-init",
        explanation: `Initial zero-indegree queue: [${queue.join(", ")}].`,
        pseudocodeLine: 2,
        state: { inDegree: { ...inDegree }, queue: [...queue] },
        boardChanges: queue.map((id) => ({ action: "enqueue", nodeId: id })),
      },
    ];

    while (queue.length > 0) {
      const u = queue.shift()!;
      order.push(u);
      const changes: Frame["boardChanges"] = [
        { action: "visit", nodeId: u },
        { action: "setLabel", nodeId: u, distance: `#${order.length}` },
      ];
      for (const v of adj.get(u) ?? []) {
        inDegree[v] = inDegree[v]! - 1;
        changes.push({ action: "markEdge", from: u, to: v, status: "tree" });
        if (inDegree[v] === 0) {
          queue.push(v);
          changes.push({ action: "enqueue", nodeId: v });
        }
      }
      frames.push({
        id: `topo-pop-${u}`,
        explanation: `Output ${u} (order #${order.length}) and decrement neighbors' in-degrees.`,
        pseudocodeLine: 4,
        state: { u, order: [...order], inDegree: { ...inDegree }, queue: [...queue] },
        boardChanges: changes,
      });
    }

    const hasCycle = order.length < input.nodes.length;
    return {
      algorithm: "topologicalSort",
      title: "Kahn's Topological Sort",
      input,
      initialDiagram: {
        id: "topo-graph",
        type: "graph",
        spec: {
          directed: true,
          layout: "circular",
          nodes: input.nodes.map((id) => ({ id, distance: `in=${inDegree[id]}` })),
          edges: input.edges.map((e) => ({ from: e.from, to: e.to })),
        },
      },
      code: {
        language: "ts",
        code: [
          "const q = nodes.filter(n => inDegree[n] === 0);",
          "while (q.length > 0) {",
          "  const u = q.shift(); order.push(u);",
          "  for (const v of adj[u]) if (--inDegree[v] === 0) q.push(v);",
          "}",
        ].join("\n"),
      },
      frames,
      result: { order, hasCycle },
    };
  },
};
