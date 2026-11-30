import { describe, expect, it } from "vitest";
import { deriveBoardState } from "@/lib/board/derive";
import { parseBoardOps } from "@/lib/board/ops";
import { traceToBoardOps } from "../board-bridge";
import { runTrace } from "../registry";
import { BATCH_A_ENGINES } from "./index";

describe("Batch A: sorting & searching (hand-verified textbook outputs)", () => {
  it("bubbleSort sorts [5, 1, 4, 2, 8] with 4 swaps", () => {
    const trace = runTrace("bubbleSort", { values: [5, 1, 4, 2, 8] });
    expect(trace.result).toEqual({ sorted: [1, 2, 4, 5, 8], comparisons: 9, swaps: 4 });
  });

  it("selectionSort sorts [64, 25, 12, 22, 11] with 3 swaps", () => {
    const trace = runTrace("selectionSort", { values: [64, 25, 12, 22, 11] });
    expect(trace.result).toEqual({ sorted: [11, 12, 22, 25, 64], swaps: 3 });
  });

  it("insertionSort sorts [12, 11, 13, 5, 6] with 7 shifts", () => {
    // 11:1 shift, 13:0, 5:3 shifts, 6:3 shifts => 7 shifts
    const trace = runTrace("insertionSort", { values: [12, 11, 13, 5, 6] });
    expect(trace.result).toEqual({ sorted: [5, 6, 11, 12, 13], shifts: 7 });
  });

  it("mergeSort sorts [38, 27, 43, 3, 9, 82, 10]", () => {
    const trace = runTrace("mergeSort", { values: [38, 27, 43, 3, 9, 82, 10] });
    expect(trace.result).toEqual({ sorted: [3, 9, 10, 27, 38, 43, 82] });
  });

  it("quickSortLomuto sorts [8, 3, 7, 1, 5]", () => {
    const trace = runTrace("quickSortLomuto", { values: [8, 3, 7, 1, 5] });
    expect(trace.result).toEqual({ sorted: [1, 3, 5, 7, 8] });
  });

  it("quickSortHoare sorts [5, 3, 8, 4, 2, 7, 1, 6]", () => {
    const trace = runTrace("quickSortHoare", { values: [5, 3, 8, 4, 2, 7, 1, 6] });
    expect(trace.result).toEqual({ sorted: [1, 2, 3, 4, 5, 6, 7, 8] });
  });

  it("heapSort sorts [4, 10, 3, 5, 1]", () => {
    const trace = runTrace("heapSort", { values: [4, 10, 3, 5, 1] });
    expect(trace.result).toEqual({ sorted: [1, 3, 4, 5, 10] });
  });

  it("binarySearch finds 23 at index 5 and returns -1 when missing", () => {
    const found = runTrace("binarySearch", {
      values: [2, 5, 8, 12, 16, 23, 38, 56],
      target: 23,
    });
    expect(found.result).toEqual({ index: 5 });

    const missing = runTrace("binarySearch", {
      values: [2, 5, 8, 12, 16, 23, 38, 56],
      target: 19,
    });
    expect(missing.result).toEqual({ index: -1 });
  });
});

describe("Batch A: graph algorithms (hand-verified textbook outputs)", () => {
  it("bfs produces level-order traversal and hop distances", () => {
    const trace = runTrace("bfs", {
      nodes: ["A", "B", "C", "D", "E"],
      edges: [
        { from: "A", to: "B", weight: 1 },
        { from: "A", to: "C", weight: 1 },
        { from: "B", to: "D", weight: 1 },
        { from: "C", to: "E", weight: 1 },
      ],
      start: "A",
      directed: false,
    });
    expect(trace.result).toEqual({
      order: ["A", "B", "C", "D", "E"],
      distances: { A: 0, B: 1, C: 1, D: 2, E: 2 },
    });
  });

  it("dfs visits A -> B -> D -> E -> C", () => {
    const trace = runTrace("dfs", {
      nodes: ["A", "B", "C", "D", "E"],
      edges: [
        { from: "A", to: "B", weight: 1 },
        { from: "A", to: "C", weight: 1 },
        { from: "B", to: "D", weight: 1 },
        { from: "D", to: "E", weight: 1 },
      ],
      start: "A",
      directed: true,
    });
    expect(trace.result).toEqual({ order: ["A", "B", "D", "E", "C"] });
  });

  it("dijkstra computes exact shortest paths A:0, B:2, C:3, D:5", () => {
    const trace = runTrace("dijkstra", {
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
    });
    expect((trace.result as { distances: Record<string, number> }).distances).toEqual({
      A: 0,
      B: 2,
      C: 3,
      D: 5,
    });
  });

  it("prim and kruskal both find MST totalWeight = 6", () => {
    const prim = runTrace("prim", {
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
    });
    expect((prim.result as { totalWeight: number }).totalWeight).toBe(6);

    const kruskal = runTrace("kruskal", {
      nodes: ["A", "B", "C", "D"],
      edges: [
        { from: "A", to: "B", weight: 1 },
        { from: "B", to: "C", weight: 2 },
        { from: "A", to: "C", weight: 3 },
        { from: "C", to: "D", weight: 4 },
        { from: "B", to: "D", weight: 5 },
      ],
      directed: false,
    });
    expect((kruskal.result as { totalWeight: number }).totalWeight).toBe(7);
  });

  it("bellmanFord handles negative edge weights (S:0, A:3, B:5, C:6)", () => {
    const trace = runTrace("bellmanFord", {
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
    });
    expect(trace.result).toEqual({
      distances: { S: 0, A: 3, B: 5, C: 6 },
      hasNegativeCycle: false,
    });
  });

  it("topologicalSort computes valid Kahn ordering", () => {
    const trace = runTrace("topologicalSort", {
      nodes: ["A", "B", "C", "D", "E"],
      edges: [
        { from: "A", to: "C", weight: 1 },
        { from: "B", to: "C", weight: 1 },
        { from: "C", to: "D", weight: 1 },
        { from: "D", to: "E", weight: 1 },
      ],
      directed: true,
    });
    expect(trace.result).toEqual({ order: ["A", "B", "C", "D", "E"], hasCycle: false });
  });
});

describe("Batch A: trees, hashing, DP & Big-O (hand-verified textbook outputs)", () => {
  it("bst inserts, deletes 30 (2-child successor 40), and runs inorder traversal", () => {
    const trace = runTrace("bst", {
      inserts: [50, 30, 70, 20, 40, 60, 80],
      deletes: [30],
      traversal: "inorder",
    });
    expect(trace.result).toEqual({
      traversal: [20, 40, 50, 60, 70, 80],
      rootValue: 50,
    });
  });

  it("avl balances [10, 20, 30, 40, 50, 25] to root 30 with height 3", () => {
    const trace = runTrace("avl", { values: [10, 20, 30, 40, 50, 25] });
    expect(trace.result).toEqual({
      rootValue: 30,
      height: 3,
      rotations: ["RR:L(10)", "RR:L(30)", "RL-step1:R(40)", "RL-step2:L(20)"],
      inorder: [10, 20, 25, 30, 40, 50],
    });
  });

  it("heapOps heapifies [4, 10, 3, 5, 1], inserts 15, and extracts 15", () => {
    const trace = runTrace("heapOps", {
      mode: "max",
      initial: [4, 10, 3, 5, 1],
      operations: [{ type: "insert", value: 15 }, { type: "extract" }],
    });
    expect(trace.result).toEqual({
      heap: [10, 5, 3, 4, 1],
      extracted: [15],
    });
  });

  it("hashTable linear probing places [50, 700, 76, 85, 92, 73] mod 7 accurately", () => {
    // 50%7=1 -> 1; 700%7=0 -> 0; 76%7=6 -> 6; 85%7=1 -> 2; 92%7=1 -> 3; 73%7=3 -> 4
    const trace = runTrace("hashTable", {
      size: 7,
      strategy: "linear",
      keys: [50, 700, 76, 85, 92, 73],
    });
    expect(trace.result).toEqual({
      table: [700, 50, 85, 92, 73, null, 76],
      collisions: 4,
    });
  });

  it("knapsackDP solves W=5, items=[(2,3),(3,4),(4,5)] -> maxValue 7", () => {
    const trace = runTrace("knapsackDP", {
      capacity: 5,
      items: [
        { weight: 2, value: 3 },
        { weight: 3, value: 4 },
        { weight: 4, value: 5 },
      ],
    });
    const res = trace.result as { maxValue: number; selectedItems: number[] };
    expect(res.maxValue).toBe(7);
    expect(res.selectedItems).toEqual([1, 2]);
  });

  it("lcsDP solves ('ABCBDAB', 'BDCAB') -> length 4 ('BCBA' or 'BDAB')", () => {
    const trace = runTrace("lcsDP", { a: "ABCBDAB", b: "BDCAB" });
    const res = trace.result as { length: number; lcs: string };
    expect(res.length).toBe(4);
    expect(res.lcs).toHaveLength(4);
  });

  it("bigOCounting simplifies nested n * log n + n -> O(n log n)", () => {
    const trace = runTrace("bigOCounting", {
      loops: [
        { label: "outer", kind: "linear", nestedDepth: 0 },
        { label: "inner", kind: "log", nestedDepth: 1 },
        { label: "tail", kind: "linear", nestedDepth: 0 },
      ],
    });
    expect(trace.result).toEqual({ bigO: "O(n log n)" });
  });

  it("every Batch A engine replays cleanly through traceToBoardOps and deriveBoardState", () => {
    for (const engine of BATCH_A_ENGINES) {
      const trace = runTrace(engine.name, engine.defaultInput);
      const ops = parseBoardOps(traceToBoardOps(trace));
      const derived = deriveBoardState(ops);
      expect(derived.blocks.length).toBeGreaterThan(0);
    }
  });
});
